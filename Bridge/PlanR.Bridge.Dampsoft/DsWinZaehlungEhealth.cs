using System.Globalization;

namespace PlanR.Bridge.Dampsoft;

/// <summary>
/// e-health-Dokumente (GUIDDAT) und Antworten (EHEALTHANT) gegen die Pläne. In DS-Win zeigt die Maske
/// "eHKP-Verwaltung" je Dokument Plannummer, Signier- und Versanddatum und einen Stand; zu einem Plan kann es
/// mehrere Antworten geben, und eine Genehmigung kann von Hand im Plan eingetragen sein, ohne dass eine Antwort sie trägt.
/// </summary>
public static partial class DsWinZaehlung
{
    /// <summary>Kürzere Werte gelten nicht als Antragsnummer: Sie träfen zufällig.</summary>
    const int AntragsnummerMindestens = 8;

    static string Patient(string roh) => roh.TrimStart('0');

    sealed class Antw
    {
        public string Type = "", Subtype = "", Status = "", Verarb = "", Zeit = "", Guid = "", Weg = "kein";
        public DateOnly? Tag;
        public int Lage;
        public long Pk, Eml;
        public List<Dok>? Dokumente;
        public PlanInfo? Plan;
    }

    sealed class Dok
    {
        public string Type = "", Subtype = "", Status = "", Stand = "", Gelesen = "", Archiv = "";
        public string Patient = "", Pnr = "", PnrArt = "leer", Guid = "", Dokuref = "", Stornoref = "";
        public DateOnly? Tag;
        public int Lage, Praxis, Verweise;
        public long Pk, Ant, Eml;
        public bool Fehler, Storniert;
        public List<Antw>? Antworten;
        public PlanInfo? Plan;
    }

    sealed class PlanInfo
    {
        public int Praxis, Nummer;
        public string Patient = "", Antragsnummer = "", Ursprung = "", Wna = "", Ehkp = "";
        public bool Abrechnung, Zuschuss, AntragsnummerDa;
        public List<Dok>? Dokumente;
        public List<Antw>? Antworten;
    }

    /// <summary>Die Pläne, wie Dokumente sie finden: über Plannummer und Patient oder über die Antragsnummer.</summary>
    sealed class Plaene
    {
        public readonly List<PlanInfo> Alle = [];
        public readonly HashSet<(int Praxis, string Patient)> Patienten = [];
        readonly Dictionary<string, List<PlanInfo>> _nachAntrag = new(StringComparer.Ordinal);
        readonly Dictionary<string, List<PlanInfo>> _nachUrsprung = new(StringComparer.Ordinal);
        readonly Dictionary<(int Praxis, int Nummer), PlanInfo> _nachNummer = [];

        static bool Antragsnummer(string nummer) => nummer.Length >= AntragsnummerMindestens && nummer.All(c => c is > ' ' and <= '~');

        static void Merken(Dictionary<string, List<PlanInfo>> ziel, string nummer, PlanInfo p)
        {
            if (!ziel.TryGetValue(nummer, out var liste)) ziel[nummer] = liste = [];
            liste.Add(p);
        }

        public void Dazu(PlanInfo p)
        {
            Alle.Add(p);
            if (Antragsnummer(p.Antragsnummer)) Merken(_nachAntrag, p.Antragsnummer, p);
            if (Antragsnummer(p.Ursprung)) Merken(_nachUrsprung, p.Ursprung, p);
            if (p.Nummer > 0) _nachNummer.TryAdd((p.Praxis, p.Nummer), p);
            if (p.Patient.Length > 0) Patienten.Add((p.Praxis, p.Patient));
        }

        public PlanInfo? NachNummer(int praxis, int nummer) => _nachNummer.GetValueOrDefault((praxis, nummer));

        /// <summary>Genau ein Plan mit dieser Antragsnummer, sonst der eine Plan, der sie als ursprüngliche trägt.</summary>
        public (string Treffer, PlanInfo? Plan) Zu(string nummer)
        {
            if (_nachAntrag.TryGetValue(nummer, out var direkt))
                return direkt.Count == 1 ? ("antragsnummer", direkt[0]) : ("mehrere", null);
            if (_nachUrsprung.TryGetValue(nummer, out var ueber))
                return ueber.Count == 1 ? ("ursprung", ueber[0]) : ("mehrere", null);
            return ("kein", null);
        }
    }

    /// <summary>Kurze, oft gleiche Texte nur einmal im Speicher halten.</summary>
    sealed class Vorrat
    {
        readonly Dictionary<string, string> _texte = new(StringComparer.Ordinal);

        public string Von(string s)
        {
            if (_texte.TryGetValue(s, out var alt)) return alt;
            _texte[s] = s;
            return s;
        }
    }

    static DateOnly TagOderFrueh(DateOnly? tag) => tag ?? DateOnly.MinValue;

    static int NachZeit(Antw x, Antw y) =>
        x.Tag != y.Tag ? TagOderFrueh(x.Tag).CompareTo(TagOderFrueh(y.Tag))
        : x.Zeit != y.Zeit ? string.CompareOrdinal(x.Zeit, y.Zeit) : x.Lage.CompareTo(y.Lage);

    static int NachZeit(Dok x, Dok y) => x.Tag != y.Tag ? TagOderFrueh(x.Tag).CompareTo(TagOderFrueh(y.Tag)) : x.Lage.CompareTo(y.Lage);

    /// <summary>Die maßgebliche von mehreren Antworten: die späteste nach Datum, Uhrzeit und Lage in der Tabelle.</summary>
    static Antw? Letzte(List<Antw>? antworten)
    {
        if (antworten is null || antworten.Count == 0) return null;
        var letzte = antworten[0];
        foreach (var a in antworten)
            if (NachZeit(a, letzte) > 0) letzte = a;
        return letzte;
    }

    /// <summary>Das maßgebliche Dokument eines Plans: das späteste nicht stornierte, sonst das späteste.</summary>
    static Dok? Massgeblich(List<Dok>? dokumente)
    {
        if (dokumente is null || dokumente.Count == 0) return null;
        Dok? gilt = null, letztes = null;
        foreach (var d in dokumente)
        {
            if (letztes is null || NachZeit(d, letztes) > 0) letztes = d;
            if (!d.Storniert && (gilt is null || NachZeit(d, gilt) > 0)) gilt = d;
        }
        return gilt ?? letztes;
    }

    static (Tabelle AntwortKopf, Tabelle DokumentKopf, Dictionary<string, object?> Antworten, Dictionary<string, object?> Dokumente, Dictionary<string, object?> Plaene) Ehealth(
        string dataRoot, HashSet<int>? praxen, Plaene plaene, string encoding, DateOnly heute, Frist frist, long grenze)
    {
        var vorrat = new Vorrat();

        var antwortSpalten = new Spalten("EHEALTHANT");
        var antworten = new List<Antw>();
        var antwortKopf = Lesen("EHEALTHANT", Path.Combine(dataRoot, "EHEALTHANT.DBF"), encoding, frist, grenze, (t, z) =>
        {
            if (!Erlaubt(t, z, praxen, encoding)) return false;
            antwortSpalten.Dazu(t, z, encoding);
            antworten.Add(new Antw
            {
                Type = vorrat.Von(Kenn(t, z, "TYPE", encoding)), Subtype = vorrat.Von(Kenn(t, z, "SUBTYPE", encoding)),
                Status = vorrat.Von(Kenn(t, z, "STATUS", encoding)), Verarb = vorrat.Von(Kenn(t, z, "VERARB", encoding)),
                Tag = Tag(t, z, "DATUM", encoding), Zeit = vorrat.Von(Inhalt(t, z, "ZEIT", encoding)), Lage = antworten.Count,
                Pk = Ganz(t, z, "PK", encoding), Eml = Ganz(t, z, "EMLINR", encoding), Guid = Inhalt(t, z, "GUID", encoding),
            });
            return true;
        });

        var dokumentSpalten = new Spalten("GUIDDAT");
        var dokumente = new List<Dok>();
        var dokumentKopf = Lesen("GUIDDAT", Path.Combine(dataRoot, "GUIDDAT.DBF"), encoding, frist, grenze, (t, z) =>
        {
            if (!Erlaubt(t, z, praxen, encoding)) return false;
            dokumentSpalten.Dazu(t, z, encoding);
            var d = new Dok
            {
                Type = vorrat.Von(Kenn(t, z, "TYPE", encoding)), Subtype = vorrat.Von(Kenn(t, z, "SUBTYPE", encoding)),
                Status = vorrat.Von(Kenn(t, z, "STATUS", encoding)), Gelesen = vorrat.Von(Kenn(t, z, "GELESEN", encoding)),
                Archiv = vorrat.Von(Kenn(t, z, "ARCHIV", encoding)),
                Patient = Patient(Inhalt(t, z, "PATNR", encoding)), Pnr = Inhalt(t, z, "PNR", encoding),
                Guid = Inhalt(t, z, "GUID", encoding), Dokuref = Inhalt(t, z, "DOKUREF", encoding), Stornoref = Inhalt(t, z, "STORNOREF", encoding),
                Tag = Tag(t, z, "DATUM", encoding), Lage = dokumente.Count, Praxis = PraxisVon(t, z, encoding),
                Pk = Ganz(t, z, "PK_ANTWORT", encoding), Ant = Ganz(t, z, "ANTINR", encoding), Eml = Ganz(t, z, "EMLINR", encoding),
                Fehler = Belegt(t, z, "ERRORMSG", encoding), Storniert = Belegt(t, z, "STORNDAT", encoding),
            };
            d.Stand = d.Storniert ? "storniert" : Belegt(t, z, "SENDEDAT", encoding) ? "gesendet" : Belegt(t, z, "SIGNDATE", encoding) ? "signiert" : "erstellt";
            dokumente.Add(d);
            return true;
        });

        var nachPk = new Dictionary<long, Antw>();
        var nachEml = new Dictionary<long, Antw>();
        var antwortNachGuid = new Dictionary<string, List<Antw>>(StringComparer.OrdinalIgnoreCase);
        foreach (var a in antworten)
        {
            if (a.Pk > 0) nachPk.TryAdd(a.Pk, a);
            if (a.Eml > 0) nachEml.TryAdd(a.Eml, a);
            if (a.Guid.Length == 0) continue;
            if (!antwortNachGuid.TryGetValue(a.Guid, out var liste)) antwortNachGuid[a.Guid] = liste = [];
            liste.Add(a);
        }
        var dokumentNachGuid = new Dictionary<string, Dok>(StringComparer.OrdinalIgnoreCase);
        foreach (var d in dokumente)
            if (d.Guid.Length > 0) dokumentNachGuid.TryAdd(d.Guid, d);

        static void Verbinden(Dok d, Antw a, string weg)
        {
            if (d.Antworten?.Contains(a) == true) return;
            (d.Antworten ??= []).Add(a);
            (a.Dokumente ??= []).Add(d);
            if (a.Weg == "kein") a.Weg = weg;
        }

        var antwortVerbindung = new Kreuz(["type", "pkAntwort", "antinr", "emlinr", "guid"]);
        foreach (var d in dokumente)
        {
            frist.Pruefen();
            if (d.Pnr.Length > 0)
            {
                (d.PnrArt, d.Plan) = plaene.Zu(d.Pnr);
                if (d.PnrArt == "kein" && int.TryParse(d.Pnr, NumberStyles.None, CultureInfo.InvariantCulture, out var nr)
                    && plaene.NachNummer(d.Praxis, nr) is { } nachNummer)
                {
                    // Eine Plannummer allein trifft leicht zufällig; erst mit demselben Patienten gilt der Plan als gefunden.
                    d.PnrArt = d.Patient.Length > 0 && nachNummer.Patient == d.Patient ? "plan" : "plannummer";
                    if (d.PnrArt == "plan") d.Plan = nachNummer;
                }
            }

            var ueberPk = d.Pk > 0 ? nachPk.GetValueOrDefault(d.Pk) : null;
            var ueberAnt = d.Ant > 0 ? nachEml.GetValueOrDefault(d.Ant) : null;
            // ANTINR kann statt der Mailnummer auch den Schlüssel der Antwort tragen.
            var antAlsPk = d.Ant > 0 && ueberAnt is null ? nachPk.GetValueOrDefault(d.Ant) : null;
            var ueberGuid = d.Guid.Length > 0 ? antwortNachGuid.GetValueOrDefault(d.Guid) : null;
            if (ueberPk is not null) Verbinden(d, ueberPk, "pkAntwort");
            if ((ueberAnt ?? antAlsPk) is { } a) Verbinden(d, a, "antinr");
            if (ueberGuid is not null)
                foreach (var g in ueberGuid) Verbinden(d, g, "guid");
            antwortVerbindung.Dazu(
                d.Type,
                d.Pk == 0 ? "leer" : ueberPk is not null ? "passt" : "kein",
                d.Ant == 0 ? "leer" : ueberAnt is not null ? "passt" : antAlsPk is not null ? "pkAntwort" : "kein",
                d.Eml == 0 ? "leer" : nachEml.ContainsKey(d.Eml) ? "passt" : "kein",
                ueberGuid is not null);

            if (d.Dokuref.Length > 0 && dokumentNachGuid.TryGetValue(d.Dokuref, out var ziel) && ziel != d) ziel.Verweise++;
            if (d.Plan is null) continue;
            (d.Plan.Dokumente ??= []).Add(d);
            if (d.Antworten is null) continue;
            foreach (var antwort in d.Antworten)
            {
                if ((d.Plan.Antworten ??= []).Contains(antwort)) continue;
                d.Plan.Antworten.Add(antwort);
                antwort.Plan ??= d.Plan;
            }
        }

        // Zwei schmale Tabellen für die Zahlen, die die Maske als Zählanzeige nennt: je Art der Stand und ob eine Antwort da ist.
        var stand = new Kreuz(["type", "stand"]);
        var mitAntwort = new Kreuz(["type", "antwort"]);
        // Die Maske zeigt eine Praxis, die Zählung alle freigegebenen: dieselbe Zahl noch einmal je Praxis.
        var jePraxis = new Kreuz(["praxis", "type", "antwort"]);
        // Zweite Zählanzeige der Maske: die Einträge eines Quartals, erst als schmale Zahl, dann je Status.
        var jeQuartal = new Kreuz(["praxis", "type", "quartal"]);
        var quartalStatus = new Kreuz(["praxis", "type", "quartal", "status", "antwortStatus"]);
        var form = new Kreuz(["type", "pnr"]);
        var verbindung = new Kreuz(["type", "subtype", "pnr", "patient"]);
        var dokGruppen = new Kreuz(["type", "status", "stand", "antworten", "subtype"]);
        var filter = new Kreuz(["type", "status", "gelesen", "archiv", "fehler"]);
        var alter = new Kreuz(["type", "antwort", "alter"]);
        var bezug = new Kreuz(["type", "dokuref", "bezugType", "verweise", "stornoref"]);
        var dokGegenPlan = new Kreuz(["type", "status", "antwortStatus", "zuschuss", "wna", "abrechnung", "stand"]);
        foreach (var d in dokumente)
        {
            frist.Pruefen();
            var zahlAntworten = d.Antworten?.Count ?? 0;
            stand.Dazu(d.Type, d.Stand);
            mitAntwort.Dazu(d.Type, zahlAntworten > 0);
            var praxis = Wert(d.Praxis.ToString(CultureInfo.InvariantCulture));
            var quartal = Quartal(d.Tag, heute);
            jePraxis.Dazu(praxis, d.Type, zahlAntworten > 0);
            jeQuartal.Dazu(praxis, d.Type, quartal);
            quartalStatus.Dazu(praxis, d.Type, quartal, d.Status, Letzte(d.Antworten)?.Status ?? "kein");
            form.Dazu(d.Type, Form(d.Pnr));
            verbindung.Dazu(d.Type, d.Subtype, d.PnrArt, d.Patient.Length > 0 && plaene.Patienten.Contains((d.Praxis, d.Patient)));
            dokGruppen.Dazu(d.Type, d.Status, d.Stand, Klasse(zahlAntworten), d.Subtype);
            filter.Dazu(d.Type, d.Status, d.Gelesen, d.Archiv, d.Fehler);
            alter.Dazu(d.Type, zahlAntworten > 0, Alter(d.Tag, heute));
            var ziel = d.Dokuref.Length > 0 ? dokumentNachGuid.GetValueOrDefault(d.Dokuref) : null;
            bezug.Dazu(
                d.Type,
                d.Dokuref.Length == 0 ? "leer" : ziel is not null ? "passt" : "kein",
                ziel?.Type ?? "kein",
                Klasse(d.Verweise),
                d.Stornoref.Length == 0 ? "leer" : dokumentNachGuid.ContainsKey(d.Stornoref) ? "passt" : "kein");
            if (d.Plan is { } plan)
                dokGegenPlan.Dazu(d.Type, d.Status, Letzte(d.Antworten)?.Status ?? "kein", plan.Zuschuss, plan.Wna, plan.Abrechnung, d.Stand);
        }

        var antwortGruppen = new Kreuz(["type", "subtype", "status", "verarb"]);
        var antwortVerbunden = new Kreuz(["type", "status", "dokumente", "weg", "dokumentType"]);
        var antwortGegenPlan = new Kreuz(["type", "status", "zuschuss", "wna", "abrechnung"]);
        foreach (var a in antworten)
        {
            antwortGruppen.Dazu(a.Type, a.Subtype, a.Status, a.Verarb);
            var arten = a.Dokumente?.Select(d => d.Type).Distinct(StringComparer.Ordinal).ToList();
            antwortVerbunden.Dazu(a.Type, a.Status, Klasse(a.Dokumente?.Count ?? 0), a.Weg, arten is null ? "kein" : arten.Count == 1 ? arten[0] : "mehrere");
            antwortGegenPlan.Dazu(
                a.Type, a.Status,
                a.Plan is null ? "kein" : a.Plan.Zuschuss, a.Plan is null ? "kein" : a.Plan.Wna, a.Plan is null ? "kein" : a.Plan.Abrechnung);
        }

        var planZeilen = new Kreuz(["dokumentStatus", "antwortStatus", "zuschuss", "wna", "abrechnung", "antworten", "dokument", "antragsnummer", "ehkp"]);
        var antwortFolgen = new Kreuz(["von", "nach"]);
        var antwortenJePlan = LeereMengen();
        var dokumenteJePlan = LeereMengen();
        foreach (var p in plaene.Alle)
        {
            if (p.Ehkp != "J" && p.Antworten is null && p.Dokumente is null) continue;
            var zahlAntworten = p.Antworten?.Count ?? 0;
            if (p.Antworten is not null)
            {
                p.Antworten.Sort(NachZeit);
                antwortenJePlan[Menge(zahlAntworten)]++;
                for (var i = 1; i < zahlAntworten; i++) antwortFolgen.Dazu(p.Antworten[i - 1].Status, p.Antworten[i].Status);
            }
            if (p.Dokumente is not null) dokumenteJePlan[Menge(p.Dokumente.Count)]++;
            var dok = Massgeblich(p.Dokumente);
            planZeilen.Dazu(
                dok?.Status ?? "kein", Letzte(p.Antworten)?.Status ?? "kein", p.Zuschuss, p.Wna, p.Abrechnung,
                Klasse(zahlAntworten), dok?.Stand ?? "kein", p.AntragsnummerDa, p.Ehkp);
        }

        return (
            antwortKopf,
            dokumentKopf,
            new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["aktiv"] = Knapp(antwortSpalten.Aktiv),
                ["werte"] = antwortSpalten.Werte(),
                ["belegt"] = antwortSpalten.Belegung(antwortKopf),
                ["gruppen"] = antwortGruppen.Aus(),
                ["verbindung"] = antwortVerbunden.Aus(),
                ["gegenPlan"] = antwortGegenPlan.Aus(),
                ["folgen"] = antwortFolgen.Aus(),
                ["jePlan"] = Mengen(antwortenJePlan),
            },
            new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["aktiv"] = Knapp(dokumentSpalten.Aktiv),
                ["werte"] = dokumentSpalten.Werte(),
                ["belegt"] = dokumentSpalten.Belegung(dokumentKopf),
                ["stand"] = stand.Aus(),
                ["antwort"] = mitAntwort.Aus(),
                ["praxis"] = jePraxis.Aus(),
                ["quartal"] = jeQuartal.Aus(),
                ["quartalStatus"] = quartalStatus.Aus(),
                ["form"] = form.Aus(),
                ["verbindung"] = verbindung.Aus(),
                ["gruppen"] = dokGruppen.Aus(),
                ["filter"] = filter.Aus(),
                ["alter"] = alter.Aus(),
                ["antwortVerbindung"] = antwortVerbindung.Aus(),
                ["bezug"] = bezug.Aus(),
                ["gegenPlan"] = dokGegenPlan.Aus(),
                ["jePlan"] = Mengen(dokumenteJePlan),
            },
            planZeilen.Aus());
    }
}
