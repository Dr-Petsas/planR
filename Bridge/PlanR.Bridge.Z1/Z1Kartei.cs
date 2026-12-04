using System.Globalization;

namespace PlanR.Bridge.Z1;

using Zeile = Dictionary<string, object?>;

/// <summary>
/// Karteikarte eines Patienten aus Z1 (Tabelle BEH), nur lesend – dieselben Antworten wie DS-Win
/// (DsWinLeistungen, DsWinNotizen): <c>{"entries":[…]}</c>, neueste zuerst.
/// <para>
/// BEH führt Leistungen und Texte in einer Folge (LFDSESSIONENTRY je Patient):
/// Leistungszeilen tragen LSTNR und GOART (g/k = BEMA, q/p = GOZ, wie in Z1Hkp), Karteitexte BEHTEXTART "k".
/// Ein zu langer Karteitext endet in BEH auf „…--&gt;[  n]“; der volle Text steht dann in FREITEXT
/// (FREITEXTART "d", LFDNR1 = n, Zeilen nach LFDZEILE).
/// </para>
/// </summary>
public static class Z1Kartei
{
    public const int LeistungenHoechstens = 60;
    public const int NotizenHoechstens = 200;
    const string Weiter = "-->[";

    static readonly Dictionary<string, string> Arten = new() { ["g"] = "bema", ["k"] = "bema", ["q"] = "goz", ["p"] = "goz" };

    /// <summary>Gebührenart, unter der Z1 eine Leistungsnummer im Katalog sucht (nur BEMA und GOZ).</summary>
    public static bool Gebuehrenart(string goart) => Arten.ContainsKey(goart.Trim());

    static string Datum(string roh)
    {
        roh = roh.Trim();
        return roh.Length == 8 && roh.All(char.IsAsciiDigit) ? $"{roh[..4]}-{roh[4..6]}-{roh[6..]}" : "";
    }

    static int Lfd(Zeile z) => int.TryParse(Py.S(z, "lfd").Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var n) ? n : 0;

    /// <summary>
    /// Leistungen: nur Zeilen, deren Nummer genau so unter ihrer Gebührenart im Z1-Katalog steht
    /// (lieber eine Leistung zu wenig als eine geratene, wie bei DS-Win).
    /// katalog: (GOART, LSTNR) → Kurztext. Anzahl: Z1 speichert Hundertstel (100 = 1).
    /// </summary>
    public static Zeile Leistungen(IEnumerable<Zeile> beh, IReadOnlyDictionary<(string Art, string Nr), string> katalog)
    {
        var aus = new List<(string Datum, int Lfd, Zeile Eintrag)>();
        foreach (var z in beh)
        {
            if (Py.S(z, "textart").Trim().Length > 0 && Py.S(z, "textart").Trim() != "d") continue;
            var art = Py.S(z, "goart").Trim();
            var nr = Py.S(z, "nr").Trim();
            if (nr.Length == 0 || !Arten.TryGetValue(art, out var kind)) continue;
            if (!katalog.TryGetValue((art, nr), out var text) || text.Trim().Length == 0) continue;
            var datum = Datum(Py.S(z, "datum"));
            if (datum.Length == 0) continue;
            if (!long.TryParse(Py.S(z, "anzahl").Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var hundertstel) || hundertstel < 1) continue;
            object anzahl = hundertstel % 100 == 0 ? (object)(int)(hundertstel / 100) : hundertstel / 100.0;
            var zaehne = Z1Planr.ZaehneAusMaske(Py.S(z, "zaehne").Trim());
            var einzeln = zaehne.Length == 2 && zaehne.All(char.IsAsciiDigit) ? zaehne : "";
            aus.Add((datum, Lfd(z), new Zeile
            {
                ["date"] = datum, ["kind"] = kind, ["nr"] = nr, ["text"] = text.Trim(),
                ["zahn"] = einzeln, ["zaehne"] = zaehne, ["anzahl"] = anzahl,
            }));
        }
        var neueste = aus
            .OrderByDescending(e => e.Datum, StringComparer.Ordinal).ThenByDescending(e => e.Lfd)
            .Take(LeistungenHoechstens).Select(e => e.Eintrag).ToList();
        return new Zeile { ["entries"] = neueste };
    }

    /// <summary>
    /// Karteitexte: aufeinanderfolgende Textzeilen desselben Tages ohne Leistung dazwischen sind ein Eintrag
    /// (so schreibt Z1 und auch die Bridge einen langen Text: eine Zeile je BEH-Satz).
    /// freitext: LFDNR1 (getrimmt) → voller Text für Zeilen, die auf „--&gt;[ n]“ enden.
    /// </summary>
    public static Zeile Notizen(IEnumerable<Zeile> beh, IReadOnlyDictionary<string, string> freitext)
    {
        var eintraege = new List<(string Datum, int Lfd, List<string> Teile)>();
        (string Datum, int Lfd, List<string> Teile)? offen = null;
        foreach (var z in beh.OrderBy(r => Datum(Py.S(r, "datum")), StringComparer.Ordinal).ThenBy(Lfd))
        {
            var datum = Datum(Py.S(z, "datum"));
            var lfd = Lfd(z);
            if (Py.S(z, "textart").Trim() != "k" || datum.Length == 0)
            {
                offen = null;
                continue;
            }
            var text = Text(Py.S(z, "text"), freitext);
            if (text.Length == 0) continue;
            if (offen is { } o && o.Datum == datum)
            {
                o.Teile.Add(text);
                continue;
            }
            var neu = (datum, lfd, new List<string> { text });
            eintraege.Add(neu);
            offen = neu;
        }
        var neueste = eintraege
            .OrderByDescending(e => e.Datum, StringComparer.Ordinal).ThenByDescending(e => e.Lfd)
            .Take(NotizenHoechstens)
            .Select(e =>
            {
                var text = string.Join(' ', e.Teile);
                return new Zeile { ["date"] = e.Datum, ["time"] = "", ["text"] = text.Length > 4000 ? text[..4000] : text };
            })
            .ToList();
        return new Zeile { ["entries"] = neueste };
    }

    /// <summary>Karteitext einer Zeile; „…--&gt;[  n]“ wird durch den vollen Freitext ersetzt, wenn es ihn gibt.</summary>
    static string Text(string roh, IReadOnlyDictionary<string, string> freitext)
    {
        var i = roh.LastIndexOf(Weiter, StringComparison.Ordinal);
        if (i >= 0)
        {
            var rest = roh[(i + Weiter.Length)..];
            var zu = rest.IndexOf(']');
            if (zu > 0 && freitext.TryGetValue(rest[..zu].Trim(), out var voll) && voll.Trim().Length > 0)
                return string.Join(' ', Py.Worte(voll));
            // Ohne Freitext bleibt der gekürzte Anfang stehen, ohne den Verweis.
            roh = roh[..i].TrimEnd('.', ' ');
        }
        return string.Join(' ', Py.Worte(roh));
    }

    /// <summary>Planliste: Stand aus den Daten des Plans (Z1 Planstatus 4 = abgerechnet, wie Z1Daten.Offen).</summary>
    public static string PlanStand(string planstatus, string genehmigt, string eingegliedert, string abgerechnet)
    {
        if (planstatus.Trim() == "4" || Datum(abgerechnet).Length > 0) return "abgerechnet";
        if (Datum(eingegliedert).Length > 0) return "eingegliedert";
        if (Datum(genehmigt).Length > 0) return "genehmigt";
        return "geplant";
    }

    /// <summary>
    /// Archivliste im Format der DS-Win-Dokumente ({"items":[…]}). Holen lassen sich die Dateien noch nicht (holbar=false),
    /// weil sie im CGM PRAXISARCHIV liegen; die Liste zeigt ReplyR, dass es z. B. Röntgenbilder gibt.
    /// </summary>
    public static Zeile Archiv(IEnumerable<Zeile> archiv) => new()
    {
        ["items"] = archiv
            .Select(z => new Zeile
            {
                ["nr"] = Py.S(z, "lfd").Trim(), ["date"] = Datum(Py.S(z, "datum")),
                ["titel"] = Py.S(z, "titel").Trim() is { Length: > 0 } t ? t : "Archiveintrag",
                ["typ"] = Py.S(z, "typ").Trim().ToLowerInvariant(), ["art"] = "archiv", ["holbar"] = false,
            })
            .Where(e => ((string)e["nr"]!).Length > 0)
            .OrderByDescending(e => (string)e["date"]!, StringComparer.Ordinal)
            .Take(200)
            .Cast<object?>()
            .ToList(),
    };
}
