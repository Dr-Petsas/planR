using System.Globalization;

namespace PlanR.Bridge.Dampsoft;

/// <summary>
/// Patientendokumente aus DS-Win, nur lesend (für ReplyR-Anlagen): QMDOC.DBF im DS-Win-Ordner führt je Dokument
/// Patientennummer (PATNR), laufende Nummer (INR), Datum, Beschreibung (DESCR) und Datei (FILE). Die Liste nennt nur
/// Datum, Beschreibung und Dateityp; eine Datei wird einzeln und nur für den eigenen Patienten geholt, nur PDF und Bilder,
/// höchstens 15 MB.
/// </summary>
public static class DsWinDokumente
{
    public const int Hoechstens = 200;
    public const long MaxBytes = 15 * 1024 * 1024;
    static readonly Dictionary<string, string> Erlaubt = new(StringComparer.OrdinalIgnoreCase)
    {
        [".pdf"] = "application/pdf", [".jpg"] = "image/jpeg", [".jpeg"] = "image/jpeg", [".png"] = "image/png",
        [".bmp"] = "image/bmp", [".tif"] = "image/tiff", [".tiff"] = "image/tiff", [".gif"] = "image/gif",
    };

    static string? Tabelle(string root)
    {
        foreach (var p in new[] { Path.Combine(root, "QMDOC.DBF"), Path.Combine(root, "daten", "QMDOC.DBF") })
            if (File.Exists(p)) return p;
        return null;
    }

    /// <summary>Pfad aus FILE: absolut wie eingetragen, sonst relativ zum DS-Win-Ordner.</summary>
    public static string Aufloesen(string root, string datei)
    {
        var d = datei.Trim().Trim('"');
        return Path.IsPathRooted(d) ? d : Path.GetFullPath(Path.Combine(root, d));
    }

    static IEnumerable<(string Inr, string Datum, string Titel, string Datei)> Zeilen(string root, string patNr, string encoding)
    {
        var pfad = Tabelle(root);
        if (pfad is null) yield break;
        var (felder, zeilen, _) = DbfTabelle.Table(pfad);
        if (!felder.ContainsKey("PATNR") || !felder.ContainsKey("FILE")) yield break;
        foreach (var z in zeilen)
        {
            if (!DbfTabelle.Active(z, felder, encoding)) continue;
            if (Text(z, felder, "PATNR", encoding).Trim() != patNr.Trim()) continue;
            var datei = Text(z, felder, "FILE", encoding).Trim();
            if (datei.Length == 0) continue;
            yield return (
                felder.ContainsKey("INR") ? Text(z, felder, "INR", encoding).Trim() : "",
                felder.ContainsKey("DATUM") ? Datum(DbfTabelle.Value(z, felder, "DATUM", encoding)) : "",
                felder.ContainsKey("DESCR") ? Text(z, felder, "DESCR", encoding).Trim() : "",
                datei);
        }
    }

    public static Dictionary<string, object?> Liste(string root, string patNr, string encoding)
    {
        var liste = Zeilen(root, patNr, encoding)
            .Where(z => z.Inr.Length > 0)
            .Select(z =>
            {
                var ext = Path.GetExtension(z.Datei).ToLowerInvariant();
                return new Dictionary<string, object?>(StringComparer.Ordinal)
                {
                    ["nr"] = z.Inr, ["date"] = z.Datum, ["titel"] = z.Titel.Length > 200 ? z.Titel[..200] : z.Titel,
                    ["typ"] = ext.TrimStart('.'), ["holbar"] = Erlaubt.ContainsKey(ext),
                };
            })
            .Concat(ViewZeilen(root, patNr, encoding).Select(v => new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["nr"] = (ViewBasis + v.Lfd).ToString(CultureInfo.InvariantCulture), ["date"] = v.Datum, ["titel"] = v.Titel,
                ["typ"] = v.Typ, ["art"] = "bild", ["holbar"] = v.Pfad is not null && Erlaubt.ContainsKey("." + v.Typ),
            }))
            .OrderByDescending(e => (string)e["date"]!, StringComparer.Ordinal)
            .Take(Hoechstens)
            .ToList();
        return new Dictionary<string, object?>(StringComparer.Ordinal) { ["items"] = liste };
    }

    /// <summary>Eine Datei des Patienten als Base64; null, wenn es sie nicht gibt oder der Typ nicht erlaubt ist.</summary>
    public static Dictionary<string, object?>? Datei(string root, string patNr, string inr, string encoding)
    {
        if (int.TryParse(inr.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var vn) && vn > ViewBasis)
            return ViewDatei(root, patNr, vn - ViewBasis, encoding);
        var z = Zeilen(root, patNr, encoding).FirstOrDefault(x => x.Inr == inr.Trim());
        if (z.Datei is null) return null;
        var pfad = Aufloesen(root, z.Datei);
        var ext = Path.GetExtension(pfad).ToLowerInvariant();
        if (!Erlaubt.TryGetValue(ext, out var mime) || !File.Exists(pfad)) return null;
        var info = new FileInfo(pfad);
        if (info.Length > MaxBytes) throw new InvalidOperationException("Datei zu groß.");
        var bytes = DbfTabelle.ReadBytesShared(pfad);
        return new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["nr"] = z.Inr, ["date"] = z.Datum, ["titel"] = z.Titel, ["name"] = Path.GetFileName(pfad), ["mime"] = mime,
            ["base64"] = Convert.ToBase64String(bytes),
        };
    }

    // ---- DS-Win-View (PATVIEW.DBF) -------------------------------------------------------------------------------------
    // UNGETESTET an einer Praxis: Aufbau von PATVIEW.DBF an einer lokalen DS-Win-Installation mit Demo-Einträgen bestimmt
    // (dort BMP-Bilder geholt; .CMP-Dateien beginnen mit „LEAD“, ein LEADTOOLS-Format, das die Bridge nicht lesen kann),
    // die Laufwerksangabe aus dem DS-Win-View-Handbuch (Leerzeichen = Laufwerk des DS-Win, 1–4 = in den
    // View-Einstellungen hinterlegte Laufwerke). Geholt werden nur Einträge, deren Datei vorhanden und ein bekanntes Format
    // ist (PDF, JPG, PNG, BMP, TIF, GIF). .CMP (eigenes Format des DS-Win-View), Verweise auf Fremdprogramme
    // (z. B. Röntgensoftware), Laufwerke 1–4 und gesperrte Einträge stehen nur in der Liste (holbar=false).

    /// <summary>Nummern über dieser Basis sind DS-Win-View-Einträge (Basis + LFDNR), darunter QMDOC-Dokumente.</summary>
    public const int ViewBasis = 800_000_000;
    const string DampsoftDatei = "@@@_DAMPSOFT_FILE_@@@";

    public sealed record ViewEintrag(int Lfd, string Datum, string Titel, string Typ, string? Pfad);

    static string? ViewTabelle(string root)
    {
        foreach (var p in new[] { Path.Combine(root, "daten", "PATVIEW.DBF"), Path.Combine(root, "PATVIEW.DBF") })
            if (File.Exists(p)) return p;
        return null;
    }

    /// <summary>
    /// Pfad aus PATVIEW.DATEI. „:\TDAMP\…“ (Laufwerk als Leerzeichen gespeichert) liegt auf dem Laufwerk des DS-Win-Ordners;
    /// „1:\…“ bis „4:\…“ sind View-Laufwerke aus den Arbeitsplatz-Einstellungen, die die Bridge nicht kennt (null).
    /// </summary>
    public static string? ViewPfad(string root, string datei)
    {
        var d = datei.Trim();
        if (d.Length < 3) return null;
        if (d.StartsWith(@":\", StringComparison.Ordinal))
        {
            var rest = d[2..];
            // Liegt DS-Win unter einer Freigabe (\\SERVER\TDAMP\DS), steht der erste Ordner (TDAMP) im DS-Win-Pfad.
            var erster = rest.Split('\\')[0];
            var i = root.IndexOf(@"\" + erster + @"\", StringComparison.OrdinalIgnoreCase);
            if (i < 0 && root.EndsWith(@"\" + erster, StringComparison.OrdinalIgnoreCase)) i = root.Length - erster.Length - 1;
            var basis = i >= 0 ? root[..i] : Path.GetPathRoot(root)?.TrimEnd('\\');
            return string.IsNullOrEmpty(basis) ? null : basis + @"\" + rest;
        }
        if (char.IsAsciiDigit(d[0]) && d[1] == ':') return null;
        return Path.IsPathRooted(d) ? d : null;
    }

    public static IEnumerable<ViewEintrag> ViewZeilen(string root, string patNr, string encoding)
    {
        var pfad = ViewTabelle(root);
        if (pfad is null) yield break;
        var (felder, zeilen, _) = DbfTabelle.Table(pfad);
        foreach (var f in new[] { "PATNR", "DATEI", "LFDNR" })
            if (!felder.ContainsKey(f)) yield break;
        string T(byte[] z, string n) => felder.ContainsKey(n) ? Text(z, felder, n, encoding).Trim() : "";
        foreach (var z in zeilen)
        {
            if (!DbfTabelle.Active(z, felder, encoding)) continue;
            if (T(z, "PATNR") != patNr.Trim()) continue;
            var lfdRoh = DbfTabelle.Value(z, felder, "LFDNR", encoding);
            if (lfdRoh is not double ld || ld < 1 || ld > 99_999_999 || ld != Math.Floor(ld)) continue;
            var datei = T(z, "DATEI");
            if (datei.Length == 0) continue;
            var typ = Path.GetExtension(datei).TrimStart('.').ToLowerInvariant();
            var extprg = T(z, "EXTPRG");
            var gesperrt = T(z, "GESPERRT").Equals("J", StringComparison.OrdinalIgnoreCase);
            var fremd = extprg.Length > 0 && extprg != DampsoftDatei;
            var titel = T(z, "SUBKAT") is { Length: > 0 } sub ? sub : T(z, "KAT") is { Length: > 0 } kat ? kat : "Bild";
            if (T(z, "ZAHN") is { Length: > 0 } zahn) titel += $" (Zahn {zahn})";
            if (titel.Length > 200) titel = titel[..200];
            var p = gesperrt || fremd ? null : ViewPfad(root, datei);
            yield return new ViewEintrag((int)ld, felder.ContainsKey("DATUM") ? Datum(DbfTabelle.Value(z, felder, "DATUM", encoding)) : "", titel, typ, p);
        }
    }

    static Dictionary<string, object?>? ViewDatei(string root, string patNr, int lfd, string encoding)
    {
        var v = ViewZeilen(root, patNr, encoding).FirstOrDefault(x => x.Lfd == lfd);
        if (v?.Pfad is null || !Erlaubt.TryGetValue("." + v.Typ, out var mime) || !File.Exists(v.Pfad)) return null;
        if (new FileInfo(v.Pfad).Length > MaxBytes) throw new InvalidOperationException("Datei zu groß.");
        var bytes = DbfTabelle.ReadBytesShared(v.Pfad);
        return new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["nr"] = (ViewBasis + lfd).ToString(CultureInfo.InvariantCulture), ["date"] = v.Datum, ["titel"] = v.Titel,
            ["name"] = Path.GetFileName(v.Pfad), ["mime"] = mime, ["base64"] = Convert.ToBase64String(bytes),
        };
    }

    static string Text(byte[] zeile, Dictionary<string, DbfField> f, string name, string encoding) =>
        Convert.ToString(DbfTabelle.Value(zeile, f, name, encoding), CultureInfo.InvariantCulture) ?? "";

    static string Datum(object? v)
    {
        if (v is DateTime dt) return dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var s = (Convert.ToString(v, CultureInfo.InvariantCulture) ?? "").Trim();
        if (s.Length == 8 && s.All(char.IsAsciiDigit)) return $"{s[..4]}-{s[4..6]}-{s[6..8]}";
        if (s.Length >= 10 && s[4] == '-' && s[7] == '-') return s[..10];
        return "";
    }
}
