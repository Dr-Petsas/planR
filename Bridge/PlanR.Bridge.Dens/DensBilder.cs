using System.Security.Cryptography;
using System.Text;

namespace PlanR.Bridge.Dens;

/// <summary>
/// Bilder und Patientendokumente aus DENSoffice, nur lesend (für ReplyR-Anlagen).
///
/// Bilder: eigene RDM-Datenbank BILDDB im Bank-Ordner (bilddb.dbd). Satz BILD_RDM (Typ 1, 70 Byte) – Aufbau an der
/// DENS-Demo (C:\Dens, rdm 8.0.508) bestimmt: 0 Bildnummer u32, 4 Patientennummer u32, 8 Bildart u16, 12 Dateiname
/// (16 Byte), 28 Datum (Tag, Monat, Jahr u16), 32 Uhrzeit (Minute, Stunde), 34 Aufnahmeart u16, 44 Text-Id u32,
/// 48 Gruppierungsart u16, 50 Gruppierung (Zähne, z. B. "11,12"). Die Bezeichnung steht in TEXTBUF_FIRST (Typ 2):
/// 0 Id u32, 4 Länge u16, 6 Text. Die Datei liegt unter IMAGEPATHn\J&lt;Jahr&gt;\&lt;Dateiname&gt;; .STI ist ein JPEG mit
/// kurzem DENS-Vorspann. Dokumente und Fotos liegen je Patient in DOKUMENTPATHn\&lt;Patientennummer&gt;.
/// </summary>
public static class DensBilder
{
    public const int Hoechstens = 200;
    public const long MaxBytes = 15 * 1024 * 1024;
    /// <summary>Nummern ab hier sind Dateien aus dem Dokumentordner, darunter Bilder aus BILDDB.</summary>
    public const int DokumentBasis = 900_000_000;

    static readonly Dictionary<string, string> Erlaubt = new(StringComparer.OrdinalIgnoreCase)
    {
        [".pdf"] = "application/pdf", [".jpg"] = "image/jpeg", [".jpeg"] = "image/jpeg", [".png"] = "image/png",
        [".bmp"] = "image/bmp", [".tif"] = "image/tiff", [".tiff"] = "image/tiff", [".gif"] = "image/gif",
        [".sti"] = "image/jpeg",
    };

    public sealed record Bild(uint Nr, uint PatNr, string Datei, string Datum, string Zeit, uint TextId, string Zaehne, int Bildart, int Aufnahmeart);

    public static Bild? BildLesen(byte[] s)
    {
        if (s.Length < 50) return null;
        var datei = DensPfad.Cp1252.GetString(s, 12, 16).Split('\0')[0].Trim();
        if (datei.Length == 0 || datei.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) return null;
        int tag = s[28], monat = s[29], jahr = BitConverter.ToUInt16(s, 30);
        var datum = jahr is > 1900 and < 2200 && monat is >= 1 and <= 12 && tag is >= 1 and <= 31 ? $"{jahr:0000}-{monat:00}-{tag:00}" : "";
        var zeit = s[33] < 24 && s[32] < 60 ? $"{s[33]:00}:{s[32]:00}" : "";
        var zaehne = s.Length > 50 ? DensPfad.Cp1252.GetString(s, 50, Math.Min(20, s.Length - 50)).Split('\0')[0].Trim() : "";
        return new Bild(BitConverter.ToUInt32(s, 0), BitConverter.ToUInt32(s, 4), datei, datum, zeit,
            BitConverter.ToUInt32(s, 44), zaehne, BitConverter.ToUInt16(s, 8), BitConverter.ToUInt16(s, 34));
    }

    public static Dictionary<uint, string> TexteLesen(IEnumerable<byte[]> saetze)
    {
        var aus = new Dictionary<uint, string>();
        foreach (var s in saetze)
        {
            if (s.Length < 7) continue;
            var laenge = Math.Min(BitConverter.ToUInt16(s, 4), s.Length - 6);
            if (laenge <= 0) continue;
            aus[BitConverter.ToUInt32(s, 0)] = DensPfad.Cp1252.GetString(s, 6, laenge).Split('\0')[0].Trim();
        }
        return aus;
    }

    /// <summary>
    /// JPEG-Inhalt einer DENS-.STI-Datei: Vorspann vorn und das angehängte Vorschaubild (BMP) hinten abgeschnitten.
    /// Das Ende wird über die JPEG-Segmente bis zum EOI-Marker bestimmt; null, wenn kein vollständiges JPEG darin steckt.
    /// </summary>
    public static byte[]? StiZuJpeg(byte[] roh)
    {
        for (var start = 0; start + 2 < roh.Length && start < 256; start++)
        {
            if (roh[start] != 0xFF || roh[start + 1] != 0xD8 || roh[start + 2] != 0xFF) continue;
            var ende = JpegEnde(roh, start);
            return ende is null ? null : roh[start..ende.Value];
        }
        return null;
    }

    static int? JpegEnde(byte[] b, int start)
    {
        var i = start + 2;
        while (i + 3 < b.Length)
        {
            if (b[i] != 0xFF) return null;
            var marker = b[i + 1];
            if (marker == 0xD9) return i + 2;
            if (marker == 0xFF) { i++; continue; }
            var laenge = (b[i + 2] << 8) | b[i + 3];
            if (laenge < 2) return null;
            i += 2 + laenge;
            if (marker != 0xDA) continue;
            // Bilddaten nach SOS bis zum nächsten echten Marker (FF 00 und RSTn gehören zu den Daten)
            while (i + 1 < b.Length && !(b[i] == 0xFF && b[i + 1] != 0x00 && b[i + 1] is < 0xD0 or > 0xD7)) i++;
        }
        return null;
    }

    /// <summary>Bilddatei im Bildordner: zuerst J&lt;Jahr&gt; aus dem Aufnahmedatum, sonst alle J*-Ordner.</summary>
    public static string? BildPfad(string bildOrdner, Bild b)
    {
        if (b.Datum.Length == 10)
        {
            var p = Path.Combine(bildOrdner, "J" + b.Datum[..4], b.Datei);
            if (File.Exists(p)) return p;
        }
        try
        {
            foreach (var d in Directory.EnumerateDirectories(bildOrdner, "J*"))
            {
                var p = Path.Combine(d, b.Datei);
                if (File.Exists(p)) return p;
            }
            var direkt = Path.Combine(bildOrdner, b.Datei);
            if (File.Exists(direkt)) return direkt;
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
        return null;
    }

    /// <summary>Stabile Nummer einer Datei im Dokumentordner (900000000 + Hash des Dateinamens).</summary>
    public static int DokumentNr(string dateiname)
    {
        var h = SHA256.HashData(Encoding.UTF8.GetBytes(dateiname.ToLowerInvariant()));
        return DokumentBasis + (int)(BitConverter.ToUInt32(h, 0) % 99_999_999u);
    }

    static IEnumerable<string> DokumentDateien(string dokOrdner, string patNr)
    {
        var ordner = Path.Combine(dokOrdner, uint.Parse(patNr).ToString());
        if (!Directory.Exists(ordner)) return [];
        try { return Directory.EnumerateFiles(ordner).Where(f => Erlaubt.ContainsKey(Path.GetExtension(f)) && !f.EndsWith(".sti", StringComparison.OrdinalIgnoreCase)).ToList(); }
        catch (IOException) { return []; }
        catch (UnauthorizedAccessException) { return []; }
    }

    public static Dictionary<string, object?> Liste(IEnumerable<Bild> bilder, IReadOnlyDictionary<uint, string> texte, string dokOrdner, string patNr)
    {
        var liste = new List<Dictionary<string, object?>>();
        foreach (var b in bilder)
        {
            var titel = texte.TryGetValue(b.TextId, out var t) && t.Length > 0 ? t : "Bild";
            if (b.Zaehne.Length > 0) titel += $" (Zahn {b.Zaehne})";
            liste.Add(new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["nr"] = b.Nr.ToString(), ["date"] = b.Datum, ["titel"] = titel, ["typ"] = "jpg", ["art"] = "bild", ["holbar"] = true,
            });
        }
        foreach (var f in DokumentDateien(dokOrdner, patNr))
        {
            var ext = Path.GetExtension(f).ToLowerInvariant();
            liste.Add(new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["nr"] = DokumentNr(Path.GetFileName(f)).ToString(), ["date"] = Aenderung(f), ["titel"] = Path.GetFileNameWithoutExtension(f),
                ["typ"] = ext.TrimStart('.'), ["art"] = "dokument", ["holbar"] = true,
            });
        }
        return new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["items"] = liste.OrderByDescending(e => (string)e["date"]!, StringComparer.Ordinal).Take(Hoechstens).ToList(),
        };
    }

    static string Aenderung(string f)
    {
        try { return File.GetLastWriteTime(f).ToString("yyyy-MM-dd"); }
        catch { return ""; }
    }

    /// <summary>Ein Bild (JPEG) oder eine Datei aus dem Dokumentordner des Patienten; null, wenn es sie nicht gibt.</summary>
    public static Dictionary<string, object?>? Datei(IEnumerable<Bild> bilder, IReadOnlyDictionary<uint, string> texte, string bildOrdner, string dokOrdner, string patNr, string nr)
    {
        if (!uint.TryParse(nr, out var n)) return null;
        if (n >= DokumentBasis)
        {
            var f = DokumentDateien(dokOrdner, patNr).FirstOrDefault(x => DokumentNr(Path.GetFileName(x)) == n);
            if (f is null) return null;
            var bytes = Lesen(f);
            return Ergebnis(nr, Aenderung(f), Path.GetFileNameWithoutExtension(f), Path.GetFileName(f), Erlaubt[Path.GetExtension(f)], bytes);
        }
        var b = bilder.FirstOrDefault(x => x.Nr == n && x.PatNr == uint.Parse(patNr));
        if (b is null) return null;
        var pfad = BildPfad(bildOrdner, b);
        if (pfad is null) return null;
        var roh = Lesen(pfad);
        var ext = Path.GetExtension(pfad).ToLowerInvariant();
        byte[]? inhalt = ext == ".sti" ? StiZuJpeg(roh) : Erlaubt.ContainsKey(ext) ? roh : null;
        if (inhalt is null) throw new InvalidOperationException("Bildformat unbekannt.");
        var titel = texte.TryGetValue(b.TextId, out var t) && t.Length > 0 ? t : "Bild";
        var mime = ext == ".sti" ? "image/jpeg" : Erlaubt[ext];
        var name = ext == ".sti" ? Path.ChangeExtension(b.Datei, ".jpg") : b.Datei;
        return Ergebnis(nr, b.Datum, titel, name, mime, inhalt);
    }

    static byte[] Lesen(string pfad)
    {
        var info = new FileInfo(pfad);
        if (info.Length > MaxBytes) throw new InvalidOperationException("Datei zu groß.");
        using var fs = new FileStream(pfad, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        var buf = new byte[fs.Length];
        fs.ReadExactly(buf);
        return buf;
    }

    static Dictionary<string, object?> Ergebnis(string nr, string datum, string titel, string name, string mime, byte[] bytes) =>
        new(StringComparer.Ordinal)
        {
            ["nr"] = nr, ["date"] = datum, ["titel"] = titel, ["name"] = name, ["mime"] = mime, ["base64"] = Convert.ToBase64String(bytes),
        };
}
