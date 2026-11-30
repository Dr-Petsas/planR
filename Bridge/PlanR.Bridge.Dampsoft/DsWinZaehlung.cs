using System.Globalization;

namespace PlanR.Bridge.Dampsoft;

/// <summary>
/// Zählt, wie DS-Win die Kassenstände der Pläne speichert: je Feldbelegung und je Stand eine Anzahl.
/// Die Antwort trägt nur Anzahlen, feste Wörter und Kennzeichen aus <see cref="Wert"/>. Namen, Geburtsdaten,
/// Patienten-, Plan- und Antragsnummern und Datumswerte einzelner Pläne werden gelesen, aber nie ausgegeben:
/// Aus diesen Spalten entsteht nur "belegt" oder "nicht belegt". Gruppen unter <see cref="Mindestzahl"/>
/// werden nicht weiter aufgeschlüsselt.
/// </summary>
public static class DsWinZaehlung
{
    public const int Mindestzahl = 5;

    /// <summary>Spalten, deren Inhalt als Kennzeichen in die Antwort darf. Jede andere Spalte zählt höchstens als belegt.</summary>
    static readonly Dictionary<string, string[]> Kennzeichen = new(StringComparer.Ordinal)
    {
        ["HKPPLAN"] = ["STATUS", "WNA", "EHKP", "EXML", "SEND", "GA", "GUEB", "HKP24"],
        ["EHKP"] = ["STATUS", "PLAN_OK", "PA_OK"],
        ["EHKPSTATUS"] = ["STATUS"],
        ["EHEALTHANT"] = ["TYPE", "SUBTYPE", "STATUS", "VERARB"],
    };

    static readonly Dictionary<string, string[]> Belegbar = new(StringComparer.Ordinal)
    {
        ["HKPPLAN"] = ["ANTRAG", "ZUSCHUSS", "EINGLIED", "ABRECH", "GUTACHTER", "USCHRIFT", "LETZTEAEND", "ANTRAGNR", "UANTRAG", "MITNR", "UMITNR", "URHKPNR"],
        ["HKPPLAN2"] = ["ANTRAGNR", "E_DATUM", "G_DATUM"],
        ["EHKP"] = ["HKPNR", "EHKP_ID"],
        ["EHKPSTATUS"] = ["HKPNR", "DATUM"],
        ["EHEALTHANT"] = ["PLANNR", "PRAXIS", "DATUM"],
    };

    /// <summary>Breiter darf eine Kennzeichen-Spalte nicht sein; sonst gilt sie als Textspalte und wird nicht ausgegeben.</summary>
    const int KennzeichenBreite = 6;

    /// <summary>
    /// Einziger Weg eines Feldinhalts in die Antwort. Höchstens zwei Buchstaben oder Ziffern bleiben, wie sie sind.
    /// Alles Längere wird zur Form: Ziffer 9, Buchstabe A, sonst ?, höchstens acht Zeichen.
    /// </summary>
    public static string Wert(object? roh)
    {
        var s = roh switch
        {
            null => "",
            bool b => b ? "T" : "F",
            double d => d == Math.Truncate(d) && Math.Abs(d) < 1e15 ? ((long)d).ToString(CultureInfo.InvariantCulture) : "9.9",
            _ => (Convert.ToString(roh, CultureInfo.InvariantCulture) ?? "").Trim(' ', '\0'),
        };
        if (s.Length == 0) return "leer";
        if (s.Length <= 2 && s.All(c => c is >= '0' and <= '9' or >= 'A' and <= 'Z' or >= 'a' and <= 'z')) return s;
        var form = new char[Math.Min(s.Length, 8)];
        for (var i = 0; i < form.Length; i++)
            form[i] = char.IsDigit(s[i]) ? '9' : char.IsLetter(s[i]) ? 'A' : '?';
        return "form:" + new string(form) + (s.Length > 8 ? "+" : "");
    }

    sealed class Tabelle
    {
        public required string Name;
        public bool Vorhanden;
        public Dictionary<string, DbfField> Felder = new(StringComparer.Ordinal);
        public List<byte[]> Aktiv = [];
        public int Saetze;
        public int Geloescht;
    }

    static Tabelle Laden(string name, string pfad, string encoding)
    {
        var t = new Tabelle { Name = name };
        if (!File.Exists(pfad)) return t;
        var (felder, zeilen, _) = DbfTabelle.Table(pfad);
        t.Vorhanden = true;
        t.Felder = felder;
        t.Saetze = zeilen.Count;
        foreach (var z in zeilen)
        {
            if (Aktiv(z, felder, encoding)) t.Aktiv.Add(z);
            else t.Geloescht++;
        }
        return t;
    }

    static bool Aktiv(byte[] zeile, Dictionary<string, DbfField> felder, string encoding)
    {
        try { return DbfTabelle.Active(zeile, felder, encoding); }
        catch { return false; }
    }

    static object? Roh(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        if (!t.Felder.ContainsKey(feld)) return null;
        return DbfTabelle.Value(zeile, t.Felder, feld, encoding);
    }

    static string Kenn(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        if (!t.Felder.TryGetValue(feld, out var f)) return "fehlt";
        if (f.Length > KennzeichenBreite || f.Kind is 'M' or 'B') return "breit";
        try { return Wert(Roh(t, zeile, feld, encoding)); }
        catch { return "unlesbar"; }
    }

    static bool Belegt(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        try
        {
            return Roh(t, zeile, feld, encoding) switch
            {
                null => false,
                string s => s.Length > 0,
                double d => d != 0,
                long l => l != 0,
                bool b => b,
                _ => true,
            };
        }
        catch { return true; }
    }

    static int Nummer(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        try
        {
            return Roh(t, zeile, feld, encoding) switch
            {
                double d when d == Math.Truncate(d) && d > 0 && d < int.MaxValue => (int)d,
                string s when int.TryParse(s.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var n) && n > 0 => n,
                _ => 0,
            };
        }
        catch { return 0; }
    }

    static DateOnly? Tag(Tabelle t, byte[] zeile, string feld, string encoding)
    {
        try
        {
            return Roh(t, zeile, feld, encoding) is string s
                && DateOnly.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;
        }
        catch { return null; }
    }

    static string Alter(DateOnly? tag, DateOnly heute)
    {
        if (tag is null) return "ohne";
        var tage = heute.DayNumber - tag.Value.DayNumber;
        return tage <= 92 ? "bis3Monate" : tage <= 366 ? "bis1Jahr" : tage <= 1096 ? "bis3Jahre" : "aelter";
    }

    static string Menge(int n) => n <= 1 ? "eins" : n == 2 ? "zwei" : n == 3 ? "drei" : "mehr";

    /// <summary>Werte ab der Mindestzahl mit Anzahl. Seltenere nur als Liste, mit einer gemeinsamen Anzahl.</summary>
    static Dictionary<string, object?> Verteilung(string feld, IEnumerable<string> werte)
    {
        var zaehler = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var w in werte) zaehler[w] = zaehler.GetValueOrDefault(w) + 1;
        var haeufig = zaehler.Where(e => e.Value >= Mindestzahl).OrderByDescending(e => e.Value).ThenBy(e => e.Key, StringComparer.Ordinal)
            .Select(e => (object?)new Dictionary<string, object?>(StringComparer.Ordinal) { ["wert"] = e.Key, ["anzahl"] = e.Value }).ToList();
        var selten = zaehler.Where(e => e.Value < Mindestzahl).OrderBy(e => e.Key, StringComparer.Ordinal).ToList();
        return new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["feld"] = feld,
            ["werte"] = haeufig,
            ["selten"] = selten.Select(e => (object?)e.Key).ToList(),
            ["seltenAnzahl"] = selten.Sum(e => e.Value),
        };
    }

    /// <summary>
    /// Kreuztabelle. Eine Gruppe unter der Mindestzahl verliert Merkmal um Merkmal von hinten (null: nicht
    /// aufgeschlüsselt) und fällt dabei mit anderen kleinen Gruppen zusammen, bis sie die Mindestzahl erreicht.
    /// </summary>
    public static Dictionary<string, object?> Gruppen(string[] merkmale, IEnumerable<object?[]> zeilen)
    {
        static string Schluessel(object?[] k) => string.Join('\u001f', k.Select(x => x switch { null => "\u0000", bool b => b ? "\u0001" : "\u0002", _ => Convert.ToString(x, CultureInfo.InvariantCulture) }));
        var zaehler = new Dictionary<string, (object?[] Merkmale, int Anzahl)>(StringComparer.Ordinal);
        void Dazu(object?[] k, int n)
        {
            var s = Schluessel(k);
            zaehler[s] = zaehler.TryGetValue(s, out var alt) ? (alt.Merkmale, alt.Anzahl + n) : (k, n);
        }
        foreach (var z in zeilen) Dazu(z, 1);
        for (var d = merkmale.Length - 1; d >= 0; d--)
        {
            var klein = zaehler.Where(e => e.Value.Anzahl < Mindestzahl).ToList();
            if (klein.Count == 0) break;
            foreach (var e in klein)
            {
                zaehler.Remove(e.Key);
                var k = (object?[])e.Value.Merkmale.Clone();
                k[d] = null;
                Dazu(k, e.Value.Anzahl);
            }
        }
        var aus = zaehler.Values.OrderByDescending(g => g.Anzahl).ThenBy(g => Schluessel(g.Merkmale), StringComparer.Ordinal).Select(g =>
        {
            var o = new Dictionary<string, object?>(StringComparer.Ordinal);
            for (var i = 0; i < merkmale.Length; i++) o[merkmale[i]] = g.Merkmale[i];
            o["anzahl"] = g.Anzahl;
            return (object?)o;
        }).ToList();
        return new Dictionary<string, object?>(StringComparer.Ordinal) { ["merkmale"] = merkmale.Cast<object?>().ToList(), ["zeilen"] = aus };
    }

    static Dictionary<string, object?> Kopf(Tabelle t)
    {
        var bekannt = Kennzeichen.GetValueOrDefault(t.Name, []).Concat(Belegbar.GetValueOrDefault(t.Name, [])).Distinct(StringComparer.Ordinal).ToList();
        return new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["tabelle"] = t.Name,
            ["vorhanden"] = t.Vorhanden,
            ["saetze"] = t.Saetze,
            ["geloescht"] = t.Geloescht,
            ["felder"] = bekannt.Where(t.Felder.ContainsKey).Select(n => (object?)new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["feld"] = n, ["art"] = Wert(t.Felder[n].Kind.ToString()), ["laenge"] = t.Felder[n].Length,
            }).ToList(),
            ["fehlen"] = bekannt.Where(n => !t.Felder.ContainsKey(n)).Cast<object?>().ToList(),
            ["weitereFelder"] = t.Felder.Keys.Count(n => !bekannt.Contains(n, StringComparer.Ordinal)),
        };
    }

    static List<object?> Verteilungen(Tabelle t, string encoding) =>
        Kennzeichen[t.Name].Select(feld => (object?)Verteilung(feld, t.Aktiv.Select(z => Kenn(t, z, feld, encoding)))).ToList();

    static List<object?> Belegungen(Tabelle t, string encoding) =>
        Belegbar[t.Name].Where(t.Felder.ContainsKey).Select(feld => (object?)new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["feld"] = feld, ["anzahl"] = t.Aktiv.Count(z => Belegt(t, z, feld, encoding)),
        }).ToList();

    static void Mischen(Tabelle ziel, Tabelle teil)
    {
        ziel.Vorhanden |= teil.Vorhanden;
        ziel.Saetze += teil.Saetze;
        ziel.Geloescht += teil.Geloescht;
        foreach (var (n, f) in teil.Felder) ziel.Felder.TryAdd(n, f);
    }

    public static Dictionary<string, object?> Zaehlen(string dataRoot, HashSet<int>? praxen, string encoding, DateOnly? heute = null)
    {
        var tag = heute ?? DateOnly.FromDateTime(DateTime.Now);
        var planKopf = new Tabelle { Name = "HKPPLAN" };
        var plan2Kopf = new Tabelle { Name = "HKPPLAN2" };
        var ehkpKopf = new Tabelle { Name = "EHKP" };
        var verlaufKopf = new Tabelle { Name = "EHKPSTATUS" };

        var planWerte = Kennzeichen["HKPPLAN"].ToDictionary(f => f, _ => new List<string>(), StringComparer.Ordinal);
        var planBelegt = Belegbar["HKPPLAN"].ToDictionary(f => f, _ => 0, StringComparer.Ordinal);
        var plan2Belegt = Belegbar["HKPPLAN2"].ToDictionary(f => f, _ => 0, StringComparer.Ordinal);
        var ehkpWerte = Kennzeichen["EHKP"].ToDictionary(f => f, _ => new List<string>(), StringComparer.Ordinal);
        var verlaufWerte = new List<string>();
        var letzterVerlauf = new List<string>();
        var planZeilen = new List<object?[]>();
        var folgen = new List<object?[]>();
        var gegen = new List<object?[]>();
        var eintraegeJePlan = new Dictionary<string, int>(StringComparer.Ordinal) { ["eins"] = 0, ["zwei"] = 0, ["drei"] = 0, ["mehr"] = 0 };
        var ehkpStand = new Dictionary<(int Praxis, int Plan), string>();
        int plaeneAktiv = 0, plan2Aktiv = 0, ehkpAktiv = 0, ehkpOhnePlan = 0, ehkpMehrfach = 0, verlaufAktiv = 0, verlaufOhnePlan = 0, ordner = 0;

        for (var n = 1; n <= 9; n++)
        {
            if (praxen is not null && !praxen.Contains(n)) continue;
            var dir = Path.Combine(dataRoot, $"PRAX{n}");
            if (!Directory.Exists(dir)) continue;
            ordner++;
            var plan = Laden("HKPPLAN", Path.Combine(dir, "HKPPLAN.DBF"), encoding);
            var plan2 = Laden("HKPPLAN2", Path.Combine(dir, "HKPPLAN2.DBF"), encoding);
            var ehkp = Laden("EHKP", Path.Combine(dir, "EHKP.DBF"), encoding);
            var verlauf = Laden("EHKPSTATUS", Path.Combine(dir, "EHKPSTATUS.DBF"), encoding);
            Mischen(planKopf, plan); Mischen(plan2Kopf, plan2); Mischen(ehkpKopf, ehkp); Mischen(verlaufKopf, verlauf);

            var plannummern = new HashSet<int>();
            foreach (var z in plan.Aktiv)
            {
                var nr = Nummer(plan, z, "HKPNR", encoding);
                if (nr > 0) plannummern.Add(nr);
            }

            var stand = new Dictionary<int, string>();
            var gesehen = new HashSet<int>();
            var doppelt = new HashSet<int>();
            foreach (var z in ehkp.Aktiv)
            {
                ehkpAktiv++;
                foreach (var feld in Kennzeichen["EHKP"]) ehkpWerte[feld].Add(Kenn(ehkp, z, feld, encoding));
                var nr = Nummer(ehkp, z, "HKPNR", encoding);
                if (nr == 0 || !plannummern.Contains(nr)) { ehkpOhnePlan++; continue; }
                if (!gesehen.Add(nr)) doppelt.Add(nr);
                stand[nr] = Kenn(ehkp, z, "STATUS", encoding);
            }
            ehkpMehrfach += doppelt.Count;
            foreach (var (nr, s) in stand) ehkpStand[(n, nr)] = s;

            var jePlan = new Dictionary<int, List<(DateOnly Tag, int Uhr, int Lage, string Stand)>>();
            for (var i = 0; i < verlauf.Aktiv.Count; i++)
            {
                var z = verlauf.Aktiv[i];
                verlaufAktiv++;
                var s = Kenn(verlauf, z, "STATUS", encoding);
                verlaufWerte.Add(s);
                var nr = Nummer(verlauf, z, "HKPNR", encoding);
                if (nr == 0 || !plannummern.Contains(nr)) { verlaufOhnePlan++; continue; }
                if (!jePlan.TryGetValue(nr, out var liste)) jePlan[nr] = liste = [];
                liste.Add((Tag(verlauf, z, "DATUM", encoding) ?? DateOnly.MinValue, Nummer(verlauf, z, "UHRZEIT", encoding), i, s));
            }
            var letzter = new Dictionary<int, string>();
            foreach (var (nr, liste) in jePlan)
            {
                liste.Sort((a, b) => a.Tag != b.Tag ? a.Tag.CompareTo(b.Tag) : a.Uhr != b.Uhr ? a.Uhr.CompareTo(b.Uhr) : a.Lage.CompareTo(b.Lage));
                eintraegeJePlan[Menge(liste.Count)]++;
                letzter[nr] = liste[^1].Stand;
                letzterVerlauf.Add(liste[^1].Stand);
                for (var i = 1; i < liste.Count; i++) folgen.Add([liste[i - 1].Stand, liste[i].Stand]);
            }
            foreach (var nr in stand.Keys.Union(letzter.Keys))
                gegen.Add([stand.GetValueOrDefault(nr, "kein"), letzter.GetValueOrDefault(nr, "kein")]);

            foreach (var z in plan.Aktiv)
            {
                plaeneAktiv++;
                foreach (var feld in Kennzeichen["HKPPLAN"]) planWerte[feld].Add(Kenn(plan, z, feld, encoding));
                foreach (var feld in Belegbar["HKPPLAN"]) if (Belegt(plan, z, feld, encoding)) planBelegt[feld]++;
                var nr = Nummer(plan, z, "HKPNR", encoding);
                var antrag = Tag(plan, z, "ANTRAG", encoding);
                var zuschuss = Tag(plan, z, "ZUSCHUSS", encoding);
                planZeilen.Add(
                [
                    Belegt(plan, z, "ABRECH", encoding),
                    zuschuss is not null,
                    antrag is not null,
                    Kenn(plan, z, "WNA", encoding),
                    Kenn(plan, z, "EHKP", encoding),
                    nr > 0 ? stand.GetValueOrDefault(nr, "kein") : "kein",
                    Belegt(plan, z, "ANTRAGNR", encoding),
                    Belegt(plan, z, "URHKPNR", encoding) || Belegt(plan, z, "UANTRAG", encoding),
                    Belegt(plan, z, "EINGLIED", encoding),
                    Belegt(plan, z, "GUTACHTER", encoding),
                    Alter(zuschuss ?? antrag, tag),
                ]);
            }
            foreach (var z in plan2.Aktiv)
            {
                plan2Aktiv++;
                foreach (var feld in Belegbar["HKPPLAN2"]) if (Belegt(plan2, z, feld, encoding)) plan2Belegt[feld]++;
            }
        }

        var antwort = Laden("EHEALTHANT", Path.Combine(dataRoot, "EHEALTHANT.DBF"), encoding);
        if (praxen is not null && antwort.Felder.ContainsKey("PRAXIS"))
            antwort.Aktiv = antwort.Aktiv.Where(z => praxen.Contains(PraxisVon(antwort, z, encoding))).ToList();
        var antwortZeilen = new List<object?[]>();
        var antwortenJePlan = new Dictionary<(int, int), int>();
        var mitPlan = 0;
        foreach (var z in antwort.Aktiv)
        {
            var praxis = PraxisVon(antwort, z, encoding);
            var nr = Nummer(antwort, z, "PLANNR", encoding);
            if (nr > 0)
            {
                mitPlan++;
                antwortenJePlan[(praxis, nr)] = antwortenJePlan.GetValueOrDefault((praxis, nr)) + 1;
            }
            antwortZeilen.Add(
            [
                Kenn(antwort, z, "TYPE", encoding),
                Kenn(antwort, z, "SUBTYPE", encoding),
                Kenn(antwort, z, "STATUS", encoding),
                Kenn(antwort, z, "VERARB", encoding),
                nr > 0 ? ehkpStand.GetValueOrDefault((praxis, nr), "kein") : "kein",
            ]);
        }
        var jeAntwortPlan = new Dictionary<string, int>(StringComparer.Ordinal) { ["eins"] = 0, ["zwei"] = 0, ["drei"] = 0, ["mehr"] = 0 };
        foreach (var anzahl in antwortenJePlan.Values) jeAntwortPlan[Menge(anzahl)]++;

        static Dictionary<string, object?> Mengen(Dictionary<string, int> m) => m.ToDictionary(e => e.Key, e => (object?)e.Value, StringComparer.Ordinal);
        static List<object?> Zahlen(Dictionary<string, int> m) => m.Select(e => (object?)new Dictionary<string, object?>(StringComparer.Ordinal) { ["feld"] = e.Key, ["anzahl"] = e.Value }).ToList();

        return new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["mindestzahl"] = Mindestzahl,
            ["praxisordner"] = ordner,
            ["tabellen"] = new List<object?> { Kopf(planKopf), Kopf(plan2Kopf), Kopf(ehkpKopf), Kopf(verlaufKopf), Kopf(antwort) },
            ["plaene"] = new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["aktiv"] = plaeneAktiv,
                ["werte"] = planWerte.Select(e => (object?)Verteilung(e.Key, e.Value)).ToList(),
                ["belegt"] = Zahlen(planBelegt.Where(e => planKopf.Felder.ContainsKey(e.Key)).ToDictionary(e => e.Key, e => e.Value, StringComparer.Ordinal)),
                ["gruppen"] = Gruppen(["abrechnung", "zuschuss", "antrag", "wna", "ehkp", "ehkpStatus", "antragsnummer", "ursprung", "eingliederung", "gutachter", "alter"], planZeilen),
            },
            ["plaene2"] = new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["aktiv"] = plan2Aktiv,
                ["belegt"] = Zahlen(plan2Belegt.Where(e => plan2Kopf.Felder.ContainsKey(e.Key)).ToDictionary(e => e.Key, e => e.Value, StringComparer.Ordinal)),
            },
            ["ehkp"] = new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["aktiv"] = ehkpAktiv,
                ["ohnePlan"] = ehkpOhnePlan,
                ["plaeneMitMehrerenSaetzen"] = ehkpMehrfach,
                ["werte"] = ehkpWerte.Select(e => (object?)Verteilung(e.Key, e.Value)).ToList(),
            },
            ["verlauf"] = new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["aktiv"] = verlaufAktiv,
                ["ohnePlan"] = verlaufOhnePlan,
                ["werte"] = new List<object?> { Verteilung("STATUS", verlaufWerte), Verteilung("LETZTER", letzterVerlauf) },
                ["eintraegeJePlan"] = Mengen(eintraegeJePlan),
                ["folgen"] = Gruppen(["von", "nach"], folgen),
                ["ehkpGegenVerlauf"] = Gruppen(["ehkpStatus", "letzterVerlauf"], gegen),
            },
            ["antworten"] = new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["aktiv"] = antwort.Aktiv.Count,
                ["mitPlan"] = mitPlan,
                ["werte"] = Verteilungen(antwort, encoding),
                ["belegt"] = Belegungen(antwort, encoding),
                ["antwortenJePlan"] = Mengen(jeAntwortPlan),
                ["gruppen"] = Gruppen(["type", "subtype", "status", "verarb", "ehkpStatus"], antwortZeilen),
            },
        };
    }

    static int PraxisVon(Tabelle t, byte[] zeile, string encoding)
    {
        try { return DsWinPfad.PraxisNummer(Roh(t, zeile, "PRAXIS", encoding)); }
        catch { return 1; }
    }
}
