using System.Text;
using System.Text.RegularExpressions;

namespace PlanR.Bridge;

/// <summary>
/// Nur lesende Bestandsaufnahme, wo ein Praxisprogramm Bilder (Röntgen, Fotos) und Dokumente ablegt – für ReplyR-Anlagen.
/// Liefert ausschließlich Metadaten: Ordnernamen bis Tiefe 2 mit Dateianzahl je Endung, Tabellen-/Dateinamen, Spaltennamen
/// von Tabellen und Ini-Einträge, deren Schlüssel nach Bild-/Dokumentablage klingt. Keine Datei- oder Tabelleninhalte,
/// keine Patientendaten. Grenzen: höchstens 4000 Einträge je Wurzel, 2 Sekunden je Wurzel.
/// </summary>
public static class Ablage
{
    static readonly Regex Schluessel = new(@"BILD|IMAGE|IMG|ARCHIV|DOKU|DOC|SCAN|VIEW|ROE|XRAY|RÖNTGEN|FOTO|PHOTO|PDF|DICOM|TWAIN|PFAD|PATH|DIR", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    static readonly Regex TabellenName = new(@"BILD|IMAGE|IMG|ARCH|DOK|DOC|SCAN|ROE|FOTO|DATEI|FILE|ANLAG|VIEW|DICOM|BRIEF", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public static Dictionary<string, object?> Uebersicht(IEnumerable<string> wurzeln, Func<string, IEnumerable<string>?>? spaltenVon = null)
    {
        var ergebnis = new List<Dictionary<string, object?>>();
        foreach (var w in wurzeln.Where(x => !string.IsNullOrWhiteSpace(x)).Distinct(StringComparer.OrdinalIgnoreCase).Take(8))
            ergebnis.Add(Wurzel(w, spaltenVon));
        // Oberste Ordner jeder festen Platte (nur Namen): zeigt z. B. einen eigenen Bildordner wie D:\DSVIEW
        var laufwerke = new List<Dictionary<string, object?>>();
        try
        {
            foreach (var d in DriveInfo.GetDrives().Where(d => d.DriveType == DriveType.Fixed && d.IsReady).Take(6))
            {
                List<string> namen;
                try { namen = Directory.EnumerateDirectories(d.RootDirectory.FullName).Select(Path.GetFileName).OfType<string>().Take(120).ToList(); }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { namen = new(); }
                laufwerke.Add(new Dictionary<string, object?>(StringComparer.Ordinal) { ["laufwerk"] = d.Name, ["ordner"] = namen });
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        return new Dictionary<string, object?>(StringComparer.Ordinal) { ["wurzeln"] = ergebnis, ["laufwerke"] = laufwerke };
    }

    static Dictionary<string, object?> Wurzel(string wurzel, Func<string, IEnumerable<string>?>? spaltenVon)
    {
        var aus = new Dictionary<string, object?>(StringComparer.Ordinal) { ["pfad"] = wurzel, ["vorhanden"] = Directory.Exists(wurzel) };
        if (!Directory.Exists(wurzel)) return aus;
        var bis = DateTime.UtcNow.AddSeconds(4);
        var ordner = new List<Dictionary<string, object?>>();
        var tabellen = new List<Dictionary<string, object?>>();
        var ini = new List<Dictionary<string, object?>>();
        var anzahl = 0;
        void Ordner(string pfad, int tiefe)
        {
            if (DateTime.UtcNow > bis || anzahl > 4000) return;
            var endungen = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            long groesse = 0;
            try
            {
                foreach (var d in Directory.EnumerateFiles(pfad))
                {
                    if (++anzahl > 4000 || DateTime.UtcNow > bis) break;
                    var e = Path.GetExtension(d).ToLowerInvariant();
                    endungen[e.Length == 0 ? "(ohne)" : e] = endungen.GetValueOrDefault(e.Length == 0 ? "(ohne)" : e) + 1;
                    try { groesse += new FileInfo(d).Length; } catch (IOException) { }
                    var name = Path.GetFileName(d);
                    if (tiefe <= 1 && (e == ".dbf" || e == ".dbd" || e == ".dat" || e == ".db" || e == ".mdb" || e == ".fdb") && TabellenName.IsMatch(name))
                    {
                        var t = new Dictionary<string, object?>(StringComparer.Ordinal) { ["datei"] = Path.GetRelativePath(wurzel, d) };
                        try { t["groesse"] = new FileInfo(d).Length; } catch (IOException) { }
                        var sp = spaltenVon?.Invoke(d);
                        if (sp is not null) t["spalten"] = sp.Take(80).ToList();
                        tabellen.Add(t);
                    }
                    if (tiefe <= 2 && e == ".ini") IniEintraege(d, wurzel, ini);
                }
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
            ordner.Add(new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["ordner"] = Path.GetRelativePath(wurzel, pfad),
                ["dateien"] = endungen.OrderByDescending(x => x.Value).Take(12).ToDictionary(x => x.Key, x => (object?)x.Value),
                ["mb"] = Math.Round(groesse / 1048576.0, 1),
            });
            if (tiefe >= 2) return;
            try
            {
                foreach (var u in Directory.EnumerateDirectories(pfad).Take(200)) Ordner(u, tiefe + 1);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        }
        Ordner(wurzel, 0);
        aus["ordner"] = ordner;
        aus["tabellen"] = tabellen;
        aus["ini"] = ini;
        aus["unvollstaendig"] = DateTime.UtcNow > bis || anzahl > 4000;
        return aus;
    }

    /// <summary>Nur Einträge, deren Schlüssel nach Ablage klingt; Werte sind Pfade/Schalter, keine Patientendaten.</summary>
    static void IniEintraege(string datei, string wurzel, List<Dictionary<string, object?>> aus)
    {
        try
        {
            var abschnitt = "";
            foreach (var roh in File.ReadLines(datei, Encoding.Latin1).Take(3000))
            {
                var z = roh.Trim();
                if (z.StartsWith('[') && z.EndsWith(']')) { abschnitt = z[1..^1]; continue; }
                var i = z.IndexOf('=');
                if (i <= 0) continue;
                var k = z[..i].Trim();
                if (!Schluessel.IsMatch(k) && !Schluessel.IsMatch(abschnitt)) continue;
                if (Regex.IsMatch(k, "PASS|PWD|KENNWORT|TOKEN|KEY|USER|LOGIN", RegexOptions.IgnoreCase)) continue;
                var v = z[(i + 1)..].Trim();
                aus.Add(new Dictionary<string, object?>(StringComparer.Ordinal)
                {
                    ["datei"] = Path.GetRelativePath(wurzel, datei), ["abschnitt"] = abschnitt, ["schluessel"] = k, ["wert"] = v.Length > 200 ? v[..200] : v,
                });
                if (aus.Count > 300) return;
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
    }
}
