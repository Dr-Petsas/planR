using System.Globalization;

namespace PlanR.Bridge.Dampsoft;

/// <summary>
/// Notizen der Karteikarte eines Patienten aus NOTIZEN.DBF, nur lesend (für ReplyR: Kontext zum Antwortbrief).
/// Dieselbe Tabelle, in die DsWinSchreiben.SaveNotiz schreibt: je Notiz mehrere Zeilen (COUNT 1..n) mit gleichem
/// DATUM und UHRZEIT, Text in NOTIZ (80 Zeichen). Ausgeblendete Notizen (SHOW ≠ "J") bleiben draußen.
/// </summary>
public static class DsWinNotizen
{
    public const int Hoechstens = 200;

    public static Dictionary<string, object?> Lesen(string daten, string patNr, string encoding)
    {
        var pfad = Path.Combine(daten, "NOTIZEN.DBF");
        var notizen = new List<Dictionary<string, object?>>();
        if (File.Exists(pfad))
        {
            var (felder, zeilen, _) = DbfTabelle.Table(pfad);
            if (felder.ContainsKey("PATNR") && felder.ContainsKey("NOTIZ") && felder.ContainsKey("DATUM"))
            {
                var gruppen = new Dictionary<(string Datum, string Zeit, string TextNr), List<(int Nr, string Text)>>();
                foreach (var z in zeilen)
                {
                    if (!DbfTabelle.Active(z, felder, encoding)) continue;
                    if (Text(z, felder, "PATNR", encoding).Trim() != patNr.Trim()) continue;
                    if (felder.ContainsKey("SHOW") && !string.Equals(Text(z, felder, "SHOW", encoding).Trim(), "J", StringComparison.OrdinalIgnoreCase)) continue;
                    var datum = Datum(DbfTabelle.Value(z, felder, "DATUM", encoding));
                    if (datum.Length == 0) continue;
                    var zeit = felder.ContainsKey("UHRZEIT") ? Text(z, felder, "UHRZEIT", encoding).Trim() : "";
                    var textNr = felder.ContainsKey("TEXTNR") ? Text(z, felder, "TEXTNR", encoding).Trim() : "";
                    var nr = felder.ContainsKey("COUNT") && int.TryParse(Text(z, felder, "COUNT", encoding).Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var n) ? n : 0;
                    var key = (datum, zeit, textNr);
                    if (!gruppen.TryGetValue(key, out var liste)) gruppen[key] = liste = new();
                    liste.Add((nr, Text(z, felder, "NOTIZ", encoding).TrimEnd()));
                }
                foreach (var (key, liste) in gruppen)
                {
                    var text = string.Join(" ", liste.OrderBy(x => x.Nr).Select(x => x.Text.Trim()).Where(t => t.Length > 0));
                    if (text.Length == 0) continue;
                    notizen.Add(new Dictionary<string, object?>(StringComparer.Ordinal)
                    {
                        ["date"] = key.Datum, ["time"] = key.Zeit, ["text"] = text.Length > 4000 ? text[..4000] : text,
                    });
                }
            }
        }
        var neueste = notizen
            .OrderByDescending(e => (string)e["date"]!, StringComparer.Ordinal)
            .ThenByDescending(e => (string)e["time"]!, StringComparer.Ordinal)
            .Take(Hoechstens)
            .ToList();
        return new Dictionary<string, object?>(StringComparer.Ordinal) { ["entries"] = neueste };
    }

    static string Text(byte[] zeile, Dictionary<string, DbfField> f, string name, string encoding) =>
        Convert.ToString(DbfTabelle.Value(zeile, f, name, encoding), CultureInfo.InvariantCulture) ?? "";

    /// <summary>Datum als JJJJ-MM-TT, egal ob die Spalte als Datum oder als Text JJJJMMTT geführt wird.</summary>
    static string Datum(object? v)
    {
        var s = (Convert.ToString(v, CultureInfo.InvariantCulture) ?? "").Trim();
        if (s.Length == 8 && s.All(char.IsAsciiDigit)) return $"{s[..4]}-{s[4..6]}-{s[6..8]}";
        if (s.Length >= 10 && s[4] == '-' && s[7] == '-') return s[..10];
        return "";
    }
}
