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
            .OrderByDescending(e => (string)e["date"]!, StringComparer.Ordinal)
            .Take(Hoechstens)
            .ToList();
        return new Dictionary<string, object?>(StringComparer.Ordinal) { ["items"] = liste };
    }

    /// <summary>Eine Datei des Patienten als Base64; null, wenn es sie nicht gibt oder der Typ nicht erlaubt ist.</summary>
    public static Dictionary<string, object?>? Datei(string root, string patNr, string inr, string encoding)
    {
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
