using System.Globalization;

namespace PlanR.Bridge.Dampsoft;

public static partial class DsWinZaehlung
{
    static string Patient(string roh) => roh.TrimStart('0');

    sealed class Antw
    {
        public string Type = "", Subtype = "", Status = "", Verarb = "", Zeit = "", Data = "", Mailbody = "", Treffer = "kein";
        public DateOnly? Tag;
        public int Lage;
        public PlanInfo? Plan;
    }

    sealed class Dok
    {
        public string Type = "", Subtype = "", Status = "", Stand = "";
        public DateOnly? Tag;
        public int Lage;
    }

    sealed class PlanInfo
    {
        public int Praxis, Nummer;
        public string Patient = "", Antragsnummer = "", Ursprung = "", Wna = "", Ehkp = "";
        public bool Abrechnung, Zuschuss, AntragsnummerDa;
        public List<Antw> Antworten = [];
        public List<Dok> Dokumente = [];
    }

    /// <summary>Die Pläne, wie Antworten und Dokumente sie finden: über die Antragsnummer oder über Plannummer und Patient.</summary>
    sealed class Plaene
    {
        public readonly List<PlanInfo> Alle = [];
        public readonly Suche Suche = new();
        public readonly HashSet<(int Praxis, string Patient)> Patienten = [];
        readonly Dictionary<string, List<PlanInfo>> _nachAntrag = new(StringComparer.Ordinal);
        readonly Dictionary<string, List<PlanInfo>> _nachUrsprung = new(StringComparer.Ordinal);
        readonly Dictionary<(int Praxis, int Nummer), PlanInfo> _nachNummer = [];

        static void Merken(Dictionary<string, List<PlanInfo>> ziel, string nummer, PlanInfo p)
        {
            if (!ziel.TryGetValue(nummer, out var liste)) ziel[nummer] = liste = [];
            liste.Add(p);
        }

        public void Dazu(PlanInfo p)
        {
            Alle.Add(p);
            if (Suche.Suchbar(p.Antragsnummer)) { Merken(_nachAntrag, p.Antragsnummer, p); Suche.Dazu(p.Antragsnummer); }
            if (Suche.Suchbar(p.Ursprung)) { Merken(_nachUrsprung, p.Ursprung, p); Suche.Dazu(p.Ursprung); }
            if (p.Nummer > 0) _nachNummer.TryAdd((p.Praxis, p.Nummer), p);
            if (p.Patient.Length > 0) Patienten.Add((p.Praxis, p.Patient));
        }

        public PlanInfo? NachNummer(int praxis, int nummer) => _nachNummer.GetValueOrDefault((praxis, nummer));

        /// <summary>Genau ein Plan mit dieser Antragsnummer, sonst der eine Plan, der sie als ursprüngliche trägt.</summary>
        public (string Treffer, PlanInfo? Plan) Zu(IEnumerable<string> nummern)
        {
            var direkt = new HashSet<PlanInfo>();
            var ueber = new HashSet<PlanInfo>();
            foreach (var nr in nummern)
            {
                if (_nachAntrag.TryGetValue(nr, out var a)) direkt.UnionWith(a);
                if (_nachUrsprung.TryGetValue(nr, out var u)) ueber.UnionWith(u);
            }
            if (direkt.Count == 1) return ("antragsnummer", direkt.First());
            if (direkt.Count > 1) return ("mehrere", null);
            if (ueber.Count == 1) return ("ursprung", ueber.First());
            return (ueber.Count > 1 ? "mehrere" : "kein", null);
        }
    }

    /// <summary>Liest ein Memo, sucht darin die Antragsnummern der Pläne und nennt, was für ein Inhalt es ist.</summary>
    static string MemoPruefen(Tabelle t, Memo memo, byte[] zeile, string feld, string encoding, Suche suche, Frist frist, HashSet<string> treffer)
    {
        if (!t.Felder.TryGetValue(feld, out var f) || f.Kind != 'M') return "fehlt";
        if (f.Length != 4) return "unlesbar";
        long zeiger;
        try { zeiger = Roh(t, zeile, feld, encoding) is long l ? l : 0; }
        catch { return "unlesbar"; }
        if (zeiger <= 0) return "leer";
        if (!memo.Vorhanden) return "ohneDatei";
        if (!frist.Offen()) return "offen";
        var daten = memo.Lesen(zeiger);
        if (daten is null) return "unlesbar";
        Durchsuchen(suche, daten, treffer);
        return MemoArt(daten);
    }

    static DateOnly TagOderFrueh(DateOnly? tag) => tag ?? DateOnly.MinValue;

    static (Dictionary<string, object?> Antworten, Dictionary<string, object?> Dokumente, Dictionary<string, object?> Plaene) Ehealth(
        string dataRoot, Tabelle antwort, Tabelle dokument, Plaene plaene, string encoding, DateOnly heute, Frist frist)
    {
        var antworten = new List<Antw>();
        var nachPk = new Dictionary<long, Antw>();
        var nachEml = new Dictionary<long, Antw>();
        var guids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        using (var memo = new Memo(Path.Combine(dataRoot, "EHEALTHANT.DBF")))
        {
            for (var i = 0; i < antwort.Aktiv.Count; i++)
            {
                var z = antwort.Aktiv[i];
                var a = new Antw
                {
                    Type = Kenn(antwort, z, "TYPE", encoding), Subtype = Kenn(antwort, z, "SUBTYPE", encoding),
                    Status = Kenn(antwort, z, "STATUS", encoding), Verarb = Kenn(antwort, z, "VERARB", encoding),
                    Tag = Tag(antwort, z, "DATUM", encoding), Zeit = Inhalt(antwort, z, "ZEIT", encoding), Lage = i,
                };
                var gefunden = new HashSet<string>(StringComparer.Ordinal);
                a.Data = MemoPruefen(antwort, memo, z, "DATA", encoding, plaene.Suche, frist, gefunden);
                a.Mailbody = MemoPruefen(antwort, memo, z, "MAILBODY", encoding, plaene.Suche, frist, gefunden);
                if (gefunden.Count > 0) (a.Treffer, a.Plan) = plaene.Zu(gefunden);
                else if (a.Data == "offen" || a.Mailbody == "offen") a.Treffer = "offen";
                a.Plan?.Antworten.Add(a);
                var pk = Ganz(antwort, z, "PK", encoding);
                if (pk > 0) nachPk.TryAdd(pk, a);
                var eml = Ganz(antwort, z, "EMLINR", encoding);
                if (eml > 0) nachEml.TryAdd(eml, a);
                var guid = Inhalt(antwort, z, "GUID", encoding);
                if (guid.Length > 0) guids.Add(guid);
                antworten.Add(a);
            }
        }

        var dokZeilen = new List<object?[]>();
        var verbindung = new List<object?[]>();
        var antwortVerbindung = new List<object?[]>();
        var dokGegenPlan = new List<object?[]>();
        var pnrFormen = new List<string>();
        using (var memo = new Memo(Path.Combine(dataRoot, "GUIDDAT.DBF")))
        {
            for (var i = 0; i < dokument.Aktiv.Count; i++)
            {
                var z = dokument.Aktiv[i];
                var praxis = PraxisVon(dokument, z, encoding);
                var patient = Patient(Inhalt(dokument, z, "PATNR", encoding));
                var d = new Dok
                {
                    Type = Kenn(dokument, z, "TYPE", encoding), Subtype = Kenn(dokument, z, "SUBTYPE", encoding),
                    Status = Kenn(dokument, z, "STATUS", encoding), Tag = Tag(dokument, z, "DATUM", encoding), Lage = i,
                    Stand = Belegt(dokument, z, "STORNDAT", encoding) ? "storniert"
                        : Belegt(dokument, z, "SENDEDAT", encoding) ? "gesendet"
                        : Belegt(dokument, z, "SIGNDATE", encoding) ? "signiert" : "erstellt",
                };

                var pnr = Inhalt(dokument, z, "PNR", encoding);
                pnrFormen.Add(Form(pnr));
                var pnrArt = "leer";
                PlanInfo? plan = null;
                if (pnr.Length > 0)
                {
                    (pnrArt, plan) = plaene.Zu([pnr]);
                    if (pnrArt == "kein" && int.TryParse(pnr, NumberStyles.None, CultureInfo.InvariantCulture, out var nr)
                        && plaene.NachNummer(praxis, nr) is { } nachNummer)
                    {
                        // Eine Plannummer allein trifft leicht zufällig; erst mit demselben Patienten gilt der Plan als gefunden.
                        pnrArt = patient.Length > 0 && nachNummer.Patient == patient ? "plan" : "plannummer";
                        if (pnrArt == "plan") plan = nachNummer;
                    }
                }

                var gefunden = new HashSet<string>(StringComparer.Ordinal);
                var data = MemoPruefen(dokument, memo, z, "DATA", encoding, plaene.Suche, frist, gefunden);
                var inhalt = data == "offen" ? "offen" : "kein";
                if (gefunden.Count > 0)
                {
                    var (art, planAusInhalt) = plaene.Zu(gefunden);
                    inhalt = art;
                    plan ??= planAusInhalt;
                }

                var pk = Ganz(dokument, z, "PK_ANTWORT", encoding);
                var ant = Ganz(dokument, z, "ANTINR", encoding);
                var eml = Ganz(dokument, z, "EMLINR", encoding);
                var a = pk > 0 && nachPk.TryGetValue(pk, out var ueberPk) ? ueberPk
                    : ant > 0 && nachEml.TryGetValue(ant, out var ueberAnt) ? ueberAnt : null;
                plan?.Dokumente.Add(d);
                if (plan is not null && a is not null && a.Plan is null)
                {
                    a.Plan = plan;
                    a.Treffer = "dokument";
                    plan.Antworten.Add(a);
                }

                dokZeilen.Add([d.Type, d.Subtype, d.Status, d.Stand, pk > 0 || ant > 0, Belegt(dokument, z, "ERRORMSG", encoding), Alter(d.Tag, heute)]);
                verbindung.Add([d.Type, d.Subtype, pnrArt, inhalt, data, patient.Length > 0 && plaene.Patienten.Contains((praxis, patient))]);
                antwortVerbindung.Add(
                [
                    d.Type,
                    pk == 0 ? "leer" : nachPk.ContainsKey(pk) ? "passt" : "kein",
                    ant == 0 ? "leer" : nachEml.ContainsKey(ant) ? "passt" : "kein",
                    eml == 0 ? "leer" : nachEml.ContainsKey(eml) ? "passt" : "kein",
                    guids.Contains(Inhalt(dokument, z, "GUID", encoding)),
                ]);
                if (plan is not null)
                    dokGegenPlan.Add([d.Type, d.Subtype, d.Status, d.Stand, a?.Status ?? "kein", plan.Zuschuss, plan.Wna, plan.Abrechnung]);
            }
        }

        var antwortGegenPlan = antworten.Select(a => new object?[]
        {
            a.Type, a.Status, a.Treffer,
            a.Plan is null ? "kein" : a.Plan.Zuschuss, a.Plan is null ? "kein" : a.Plan.Wna, a.Plan is null ? "kein" : a.Plan.Abrechnung,
            a.Subtype, a.Verarb,
        }).ToList();

        var planZeilen = new List<object?[]>();
        var antwortFolgen = new List<object?[]>();
        var antwortenJePlan = LeereMengen();
        var dokumenteJePlan = LeereMengen();
        foreach (var p in plaene.Alle)
        {
            if (p.Ehkp != "J" && p.Antworten.Count == 0 && p.Dokumente.Count == 0) continue;
            p.Antworten.Sort((x, y) => x.Tag != y.Tag ? TagOderFrueh(x.Tag).CompareTo(TagOderFrueh(y.Tag))
                : x.Zeit != y.Zeit ? string.CompareOrdinal(x.Zeit, y.Zeit) : x.Lage.CompareTo(y.Lage));
            p.Dokumente.Sort((x, y) => x.Tag != y.Tag ? TagOderFrueh(x.Tag).CompareTo(TagOderFrueh(y.Tag)) : x.Lage.CompareTo(y.Lage));
            if (p.Antworten.Count > 0) antwortenJePlan[Menge(p.Antworten.Count)]++;
            if (p.Dokumente.Count > 0) dokumenteJePlan[Menge(p.Dokumente.Count)]++;
            for (var i = 1; i < p.Antworten.Count; i++) antwortFolgen.Add([p.Antworten[i - 1].Status, p.Antworten[i].Status]);
            var antw = p.Antworten.Count > 0 ? p.Antworten[^1] : null;
            var dok = p.Dokumente.Count > 0 ? p.Dokumente[^1] : null;
            planZeilen.Add(
            [
                p.Abrechnung, p.Zuschuss, p.Wna, antw?.Status ?? "kein", antw?.Type ?? "kein",
                dok?.Stand ?? "kein", dok?.Status ?? "kein", p.AntragsnummerDa, p.Ehkp,
            ]);
        }

        return (
            new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["sucheVollstaendig"] = !frist.Abgelaufen,
                ["gesuchteNummern"] = Knapp(plaene.Suche.Anzahl),
                ["memo"] = Gruppen(["type", "data", "mailbody"], antworten.Select(a => new object?[] { a.Type, a.Data, a.Mailbody })),
                ["gegenPlan"] = Gruppen(["type", "status", "treffer", "zuschuss", "wna", "abrechnung", "subtype", "verarb"], antwortGegenPlan),
                ["verbunden"] = Mengen(antwortenJePlan),
                ["folgen"] = Gruppen(["von", "nach"], antwortFolgen),
            },
            new Dictionary<string, object?>(StringComparer.Ordinal)
            {
                ["pnr"] = Verteilung("PNR", pnrFormen),
                ["gruppen"] = Gruppen(["type", "subtype", "status", "stand", "antwort", "fehler", "alter"], dokZeilen),
                ["verbindung"] = Gruppen(["type", "subtype", "pnr", "inhalt", "data", "patient"], verbindung),
                ["antwortVerbindung"] = Gruppen(["type", "pkAntwort", "antinr", "emlinr", "guid"], antwortVerbindung),
                ["gegenPlan"] = Gruppen(["type", "subtype", "status", "stand", "antwortStatus", "zuschuss", "wna", "abrechnung"], dokGegenPlan),
                ["jePlan"] = Mengen(dokumenteJePlan),
            },
            Gruppen(["abrechnung", "zuschuss", "wna", "antwortStatus", "antwortType", "dokument", "dokumentStatus", "antragsnummer", "ehkp"], planZeilen));
    }
}
