using System.Reflection;
using System.Text.Json;
using System.Text.Json.Nodes;
using PlanR.Bridge.Dampsoft;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>
/// Die Zählabfrage gibt nur Anzahlen, feste Wörter und kurze Kennzeichen aus, und keine Anzahl zwischen 1 und 4.
/// Sie liest nur HKPPLAN, EHEALTHANT und GUIDDAT, ohne Anhänge, und hält die Lesesperre der Bridge nicht.
/// Erfundene Daten; die Namen, Nummern und Geburtsdaten hier sind Marken, die in keiner Antwort auftauchen dürfen.
/// </summary>
public sealed class DsWinZaehlungTests : IDisposable
{
    const string Enc = "cp1252";
    static readonly DateOnly Heute = new(2026, 11, 29);
    readonly string _wurzel = Path.Combine(Path.GetTempPath(), "planr-zaehlung-" + Guid.NewGuid().ToString("N"));
    readonly string _daten;

    public DsWinZaehlungTests()
    {
        _daten = Path.Combine(_wurzel, "daten");
        DbfTabelle.CacheLeeren();
    }

    public void Dispose()
    {
        DbfTabelle.CacheLeeren();
        try { Directory.Delete(_wurzel, true); } catch { /* Temp räumt Windows */ }
    }

    static readonly (string, char, int)[] Plan =
    [
        ("PATNR", 'C', 5), ("HKPNR", 'N', 6), ("NAME", 'C', 25), ("VORNAME", 'C', 25), ("GEBDAT", 'D', 8),
        ("ANTRAG", 'D', 8), ("ZUSCHUSS", 'D', 8), ("EINGLIED", 'D', 8), ("ABRECH", 'D', 8), ("GUTACHTER", 'D', 8),
        ("LETZTEAEND", 'D', 8), ("WNA", 'C', 1), ("EHKP", 'C', 1), ("STATUS", 'C', 6), ("SEND", 'N', 1),
        ("ANTRAGNR", 'C', 30), ("UANTRAG", 'C', 30), ("URHKPNR", 'N', 6), ("DEL", 'C', 1),
    ];

    static string[] PlanZeile(int nr, string antrag = "", string zuschuss = "", string wna = "N", string ehkp = "J",
        string status = "", string antragnr = "", string pat = "4711", string name = "Marknachname", string abrech = "", string uantrag = "") =>
        [pat.PadLeft(5), nr.ToString(), name, "Markvorname", "19630417", antrag, zuschuss, "", abrech, "", "20261003", wna, ehkp, status, "1", antragnr, uantrag, "", ""];

    /// <summary>Wie in DS-Win: Der Inhalt der Antwort steht in Memos, die Plannummer bleibt leer.</summary>
    static readonly (string, char, int)[] Antwort =
    [
        ("PK", 'N', 8), ("EMLINR", 'N', 10), ("GUID", 'C', 65), ("DATUM", 'D', 8), ("ZEIT", 'C', 6), ("TYPE", 'N', 2), ("SUBTYPE", 'N', 2),
        ("PLANNR", 'C', 8), ("PRAXIS", 'C', 1), ("DATA", 'M', 4), ("MAILBODY", 'M', 4), ("STATUS", 'C', 6), ("VERARB", 'C', 1),
    ];

    static string[] AntwortZeile(int pk, string status, string guid = "", string datum = "20261110", string zeit = "101500", string type = "4", string data = "") =>
        [pk.ToString(), (9000 + pk).ToString(), guid.Length > 0 ? guid : "antwort-" + pk, datum, zeit, type, "0", "", "1", data, "", status, "J"];

    static readonly (string, char, int)[] Dokument =
    [
        ("GUID", 'C', 65), ("PATNR", 'C', 5), ("DATUM", 'D', 8), ("TYPE", 'N', 2), ("SUBTYPE", 'N', 2), ("PRAXIS", 'C', 1), ("PNR", 'C', 50),
        ("DATA", 'M', 4), ("STATUS", 'C', 6), ("SIGNDATE", 'D', 8), ("SIGNTIME", 'C', 6), ("SENDEDAT", 'D', 8), ("EMLINR", 'N', 6), ("ANTINR", 'N', 6),
        ("STORNDAT", 'D', 8), ("DOKUREF", 'C', 65), ("GELESEN", 'C', 1), ("PK_ANTWORT", 'N', 8), ("BETREFF", 'C', 100), ("ERRORMSG", 'M', 4), ("ARCHIV", 'C', 1),
    ];

    static string[] DokumentZeile(int nr, string pnr = "", string status = "V", string gesendet = "20261102", string storno = "",
        int pkAntwort = 0, int antinr = 0, string pat = "4711", string type = "4", string datum = "20261101", string dokuref = "", string data = "", string archiv = "N") =>
        ["dok-" + nr, pat.PadLeft(5), datum, type, "0", "1", pnr, data, status, "20261101", "091500", gesendet, "", antinr > 0 ? antinr.ToString() : "", storno, dokuref, "J",
            pkAntwort > 0 ? pkAntwort.ToString() : "", "Marknachname Markvorname", "", archiv];

    static string Nummer(int i) => "Z77" + (123456789012345 + i);

    void Plaene(params string[][] zeilen) => TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN.DBF"), Plan, zeilen);
    void Antworten(IEnumerable<string[]> zeilen) => TestDbf.Schreiben(Path.Combine(_daten, "EHEALTHANT.DBF"), Antwort, [.. zeilen]);
    void Dokumente(IEnumerable<string[]> zeilen) => TestDbf.Schreiben(Path.Combine(_daten, "GUIDDAT.DBF"), Dokument, [.. zeilen]);

    string Json(HashSet<int>? praxen = null, TimeSpan? zeit = null, long? hoechstens = null) =>
        JsonSerializer.Serialize(DsWinZaehlung.Zaehlen(_daten, praxen, Enc, Heute, zeit, hoechstens));

    static IEnumerable<string> Texte(JsonElement e) => e.ValueKind switch
    {
        JsonValueKind.String => [e.GetString()!],
        JsonValueKind.Array => e.EnumerateArray().SelectMany(Texte),
        JsonValueKind.Object => e.EnumerateObject().SelectMany(p => Texte(p.Value)),
        _ => [],
    };

    static IEnumerable<string> Schluessel(JsonElement e) => e.ValueKind switch
    {
        JsonValueKind.Array => e.EnumerateArray().SelectMany(Schluessel),
        JsonValueKind.Object => e.EnumerateObject().SelectMany(p => Schluessel(p.Value).Prepend(p.Name)),
        _ => [],
    };

    /// <summary>Alle Zahlen der Antwort mit dem Schlüssel, unter dem sie stehen.</summary>
    static IEnumerable<(string Schluessel, int Zahl)> Zahlen(JsonElement e, string unter = "") => e.ValueKind switch
    {
        JsonValueKind.Number => [(unter, e.GetInt32())],
        JsonValueKind.Array => e.EnumerateArray().SelectMany(x => Zahlen(x, unter)),
        JsonValueKind.Object => e.EnumerateObject().SelectMany(p => Zahlen(p.Value, p.Name)),
        _ => [],
    };

    /// <summary>Aufbau der Antwort und der Tabellen, keine Anzahl von Plänen, Antworten oder Dokumenten.</summary>
    static readonly HashSet<string> Aufbau = ["fassung", "mindestzahl", "praxisordner", "laenge", "weitereFelder"];

    static void KeineKleineZahl(JsonElement wurzel)
    {
        foreach (var (schluessel, zahl) in Zahlen(wurzel))
            Assert.True(Aufbau.Contains(schluessel) || zahl == 0 || zahl >= DsWinZaehlung.Mindestzahl, $"Kleine Anzahl unter {schluessel}: {zahl}");
    }

    static List<JsonElement> Zeilen(JsonElement bereich, string tabelle) => bereich.GetProperty(tabelle).GetProperty("zeilen").EnumerateArray().ToList();

    static bool Ist(JsonElement zeile, string merkmal, string wert) =>
        zeile.GetProperty(merkmal).ValueKind == JsonValueKind.String && zeile.GetProperty(merkmal).GetString() == wert;

    static bool Ist(JsonElement zeile, string merkmal, bool wert) =>
        zeile.GetProperty(merkmal).ValueKind == (wert ? JsonValueKind.True : JsonValueKind.False);

    static bool Anzahl(JsonElement zeile, int anzahl) =>
        zeile.GetProperty("anzahl").ValueKind == JsonValueKind.Number && zeile.GetProperty("anzahl").GetInt32() == anzahl;

    static JsonElement Kopf(JsonElement wurzel, string tabelle) =>
        wurzel.GetProperty("tabellen").EnumerateArray().Single(t => t.GetProperty("tabelle").GetString() == tabelle);

    [Fact]
    public void Namen_Nummern_und_Geburtsdaten_koennen_nicht_in_der_Antwort_stehen()
    {
        // Jede Spalte trägt eine Marke, auch die Kennzeichen-Spalten, in denen so etwas nie stehen sollte.
        Plaene([.. Enumerable.Range(0, 12).Select(i => PlanZeile(830000 + i, antrag: "20260913", zuschuss: i % 2 == 0 ? "20260921" : "", wna: i % 3 == 0 ? "J" : "N",
            status: "Mark" + i, antragnr: Nummer(i), pat: (4700 + i).ToString(), name: "Marknachname" + i))]);
        Antworten(Enumerable.Range(0, 12).Select(i => new[]
        {
            (4711 + i).ToString(), (830000 + i).ToString(), "kennung-marknachname-4711-" + i, "20260921", "143200", "2", (i % 2).ToString(), (830000 + i).ToString(), "1",
            "<Antwort><Name>Marknachname</Name><Antragsnummer>" + Nummer(i) + "</Antragsnummer></Antwort>", "Marknachname Markvorname 17.04.1963", "Mark" + i, "J",
        }));
        // PNR trägt hier abwechselnd Antragsnummer, Plannummer, Patientennummer und einen Namen.
        Dokumente(Enumerable.Range(0, 12).Select(i => DokumentZeile(i,
            pnr: (i % 4) switch { 0 => Nummer(i), 1 => (830000 + i).ToString(), 2 => "47", _ => "Marknachname" },
            status: "Mark" + i, pkAntwort: 4711 + i, pat: (4700 + i).ToString(), dokuref: "dok-" + (i + 1) % 12, data: "<Antrag>Marknachname</Antrag>")));

        var json = Json();
        foreach (var marke in new[]
        {
            "Mark", "mark", "4711", "4700", "4701", "8300", "830", "Z77", "771234", "1234567", "1963", "0417", "17.04",
            "2026", "0913", "0921", "1003", "1101", "1102", "09-13", "09-21", "0915", "1432", "kennung", "dok-", "Beispiel", "47\"",
        })
            Assert.DoesNotContain(marke, json);

        using var doc = JsonDocument.Parse(json);
        var erlaubt = new HashSet<string>(StringComparer.Ordinal)
        {
            "leer", "kein", "fehlt", "breit", "unlesbar", "ohne", "bis3Monate", "bis1Jahr", "bis3Jahre", "aelter", "wenige", "fastAlle",
            "HKPPLAN", "EHEALTHANT", "GUIDDAT",
            "abrechnung", "zuschuss", "antrag", "wna", "ehkp", "antragsnummer", "ursprung", "eingliederung", "gutachter", "alter", "von", "nach",
            "type", "subtype", "status", "verarb", "stand", "antwort", "antworten", "praxis", "quartal", "aktuell", "vorig", "frueher", "spaeter", "fehler", "pnr", "patient", "pkAntwort", "antinr", "emlinr", "guid",
            "antwortStatus", "dokument", "dokumente", "dokumentStatus", "dokumentType", "weg", "gelesen", "archiv", "dokuref", "stornoref", "bezugType", "verweise",
            "passt", "mehrere", "plan", "plannummer", "erstellt", "signiert", "gesendet", "storniert", "eins", "zwei", "drei", "mehr",
        };
        var feldnamen = new HashSet<string>(StringComparer.Ordinal)
        {
            "STATUS", "WNA", "EHKP", "EXML", "SEND", "GA", "GUEB", "HKP24", "TYPE", "SUBTYPE", "VERARB",
            "ANTRAG", "ZUSCHUSS", "EINGLIED", "ABRECH", "GUTACHTER", "USCHRIFT", "LETZTEAEND", "ANTRAGNR", "UANTRAG", "MITNR", "UMITNR", "URHKPNR",
            "PK", "PLANNR", "PRAXIS", "DATUM", "ZEIT", "GUID", "EMLINR", "DATA", "MAILBODY", "EXTFILE",
            "GELESEN", "ARCHIV", "EPASTATUS", "GTYPE", "BEKVART", "KIMINDEX", "PVSWECHSEL",
            "PATNR", "PNR", "SIGNDATE", "SENDEDAT", "STORNDAT", "TIMEOUTDAT", "DRUCKDAT", "ANTINR", "PK_ANTWORT", "DOKUREF", "STORNOREF",
            "SIGNEDDATA", "ERRORMSG", "SIGSTATUS", "PDF", "FREMDNR",
        };
        foreach (var text in Texte(doc.RootElement))
        {
            var kurz = text.Length <= 2 && text.All(c => char.IsAsciiLetterOrDigit(c) || "ÄÖÜäöüß".Contains(c));
            var form = text.StartsWith("form:", StringComparison.Ordinal) && text.Length <= 14 && text[5..].All(c => c is '9' or 'A' or '?' or '+');
            Assert.True(kurz || form || erlaubt.Contains(text) || feldnamen.Contains(text), $"Unerwarteter Text in der Antwort: {text}");
        }
        // Schlüssel sind feste Wörter aus dem Programm, nie ein Feldinhalt.
        foreach (var name in Schluessel(doc.RootElement))
            Assert.True(name.All(char.IsAsciiLetter), $"Unerwarteter Schlüssel: {name}");
        KeineKleineZahl(doc.RootElement);
        // Die Marken wurden gelesen: Dokumente, Antworten und Pläne sind gefunden und verbunden, sonst bewiese der Test nichts.
        var dok = doc.RootElement.GetProperty("dokumente");
        Assert.Equal(12, dok.GetProperty("aktiv").GetInt32());
        Assert.Contains(Zeilen(dok, "antwortVerbindung"), g => Ist(g, "pkAntwort", "passt") && Anzahl(g, 12));
        Assert.Contains(Zeilen(dok, "bezug"), g => Ist(g, "dokuref", "passt") && Ist(g, "verweise", "eins") && Anzahl(g, 12));
        // Sechs der zwölf Dokumente treffen einen Plan: drei über die Antragsnummer, drei über Plannummer und Patient.
        Assert.Equal(6, Zeilen(dok, "gegenPlan").Sum(g => g.GetProperty("anzahl").GetInt32()));
    }

    [Fact]
    public void Feldinhalte_werden_nur_als_kurzes_Kennzeichen_oder_als_Form_ausgegeben()
    {
        Assert.Equal("leer", DsWinZaehlung.Wert(""));
        Assert.Equal("leer", DsWinZaehlung.Wert(null));
        Assert.Equal("leer", DsWinZaehlung.Wert("   "));
        Assert.Equal("J", DsWinZaehlung.Wert("J"));
        Assert.Equal("12", DsWinZaehlung.Wert(12d));
        Assert.Equal("0", DsWinZaehlung.Wert(0d));
        Assert.Equal("form:999", DsWinZaehlung.Wert(471d));
        Assert.Equal("form:AAAAAA", DsWinZaehlung.Wert("Muster"));
        Assert.Equal("form:99?99?99+", DsWinZaehlung.Wert("17.04.1963"));
        Assert.Equal("form:A?", DsWinZaehlung.Wert("Ä-"));
        Assert.Equal("form:?", DsWinZaehlung.Wert("-"));
        Assert.Equal("T", DsWinZaehlung.Wert(true));
        // Ein Kennzeichen mit Umlaut blieb in der ersten Zählung verdeckt.
        Assert.Equal("ÄA", DsWinZaehlung.Wert("ÄA"));
        Assert.Equal("ü", DsWinZaehlung.Wert("ü"));
        Assert.Equal("form:AA", DsWinZaehlung.Wert("éA"));
    }

    [Fact]
    public void Eine_Spalte_die_Nummern_tragen_kann_gibt_nur_ihre_Form_her()
    {
        Assert.Equal("leer", DsWinZaehlung.Form(""));
        Assert.Equal("form:99", DsWinZaehlung.Form("47"));
        Assert.Equal("form:9", DsWinZaehlung.Form(3d));
        Assert.Equal("form:A9999999+", DsWinZaehlung.Form("Z77123456789012345"));
    }

    [Fact]
    public void Eine_Anzahl_von_1_bis_4_wird_nie_als_Zahl_genannt()
    {
        Assert.Equal(0, DsWinZaehlung.Knapp(0));
        Assert.Equal("wenige", DsWinZaehlung.Knapp(1));
        Assert.Equal("wenige", DsWinZaehlung.Knapp(4));
        Assert.Equal(5, DsWinZaehlung.Knapp(5));
        // 398 von 400: Die Differenz 2 wäre sonst ablesbar.
        Assert.Equal("fastAlle", DsWinZaehlung.Knapp(398, 400));
        Assert.Equal(395, DsWinZaehlung.Knapp(395, 400));
        Assert.Equal(400, DsWinZaehlung.Knapp(400, 400));
        Assert.Equal("wenige", DsWinZaehlung.Knapp(3, 6));
    }

    [Fact]
    public void Ein_einzelner_seltener_Wert_laesst_sich_nicht_ausrechnen()
    {
        // 4672-mal N, 3127-mal leer, einmal J: Früher stand die 1 als gemeinsame Anzahl der seltenen Werte da.
        var v = DsWinZaehlung.Verteilung("EXML", Enumerable.Repeat("N", 4672).Concat(Enumerable.Repeat("leer", 3127)).Append("J"));
        var werte = (List<object?>)v["werte"]!;
        var einzig = (Dictionary<string, object?>)Assert.Single(werte)!;
        Assert.Equal("N", einzig["wert"]);
        Assert.Equal(4672, einzig["anzahl"]);
        Assert.Equal("J", Assert.Single((List<object?>)v["selten"]!));
        Assert.Equal("leer", Assert.Single((List<object?>)v["seltenMit"]!));
        Assert.Equal(3128, v["seltenAnzahl"]);

        var ohne = DsWinZaehlung.Verteilung("WNA", Enumerable.Repeat("N", 20).Concat(Enumerable.Repeat("J", 6)));
        Assert.Empty((List<object?>)ohne["selten"]!);
        Assert.Empty((List<object?>)ohne["seltenMit"]!);
        Assert.Equal(0, ohne["seltenAnzahl"]);

        var nurSelten = DsWinZaehlung.Verteilung("WNA", ["N", "N", "J"]);
        Assert.Empty((List<object?>)nurSelten["werte"]!);
        Assert.Equal("wenige", nurSelten["seltenAnzahl"]);
    }

    [Fact]
    public void Kleine_Gruppen_werden_nicht_weiter_aufgeschluesselt()
    {
        // 7 und 6 gleiche offene Anträge, dazu 2 abgelehnte und 1 ersetzter Plan: Die drei Einzelnen dürfen nicht je für sich stehen.
        var zeilen = Enumerable.Range(1, 7).Select(i => PlanZeile(i, antrag: "20261101")).ToList();
        zeilen.AddRange(Enumerable.Range(11, 6).Select(i => PlanZeile(i, antrag: "20250901")));
        zeilen.Add(PlanZeile(8, antrag: "20261101", wna: "J"));
        zeilen.Add(PlanZeile(9, antrag: "20261101", wna: "J"));
        zeilen.Add(PlanZeile(10, antrag: "20250301", zuschuss: "20250310", wna: "J"));
        Plaene([.. zeilen]);

        using var doc = JsonDocument.Parse(Json());
        var plaene = doc.RootElement.GetProperty("plaene");
        Assert.Equal(16, plaene.GetProperty("aktiv").GetInt32());
        var gruppen = Zeilen(plaene, "gruppen");
        Assert.Equal(16, gruppen.Sum(g => g.GetProperty("anzahl").GetInt32()));
        var gross = gruppen.Single(g => Anzahl(g, 7));
        Assert.Equal("N", gross.GetProperty("wna").GetString());
        Assert.True(gross.GetProperty("antrag").GetBoolean());
        Assert.False(gross.GetProperty("zuschuss").GetBoolean());
        Assert.Equal("bis3Monate", gross.GetProperty("alter").GetString());
        // Der Rest von 3 nimmt die kleinste übrige Gruppe auf: 9 ohne jedes Merkmal, die 3 ist nicht mehr auszurechnen.
        var rest = gruppen.Single(g => Anzahl(g, 9));
        Assert.All(rest.EnumerateObject().Where(p => p.Name != "anzahl"), p => Assert.Equal(JsonValueKind.Null, p.Value.ValueKind));
        Assert.Equal(2, gruppen.Count);

        var wna = plaene.GetProperty("werte").EnumerateArray().Single(v => v.GetProperty("feld").GetString() == "WNA");
        Assert.Empty(wna.GetProperty("werte").EnumerateArray());
        Assert.Equal("J", wna.GetProperty("selten")[0].GetString());
        Assert.Equal("N", wna.GetProperty("seltenMit")[0].GetString());
        Assert.Equal(16, wna.GetProperty("seltenAnzahl").GetInt32());
        KeineKleineZahl(doc.RootElement);
    }

    [Fact]
    public void Ein_Rest_unter_der_Mindestzahl_steht_nie_als_Zahl_da()
    {
        // Nur zwei Zeilen überhaupt: Es gibt nichts zum Zusammenlegen, also "wenige".
        var rest = DsWinZaehlung.Gruppen(["a", "b"], [["x", "1"], ["y", "2"]]);
        var o = (Dictionary<string, object?>)Assert.Single((List<object?>)rest["zeilen"]!)!;
        Assert.Null(o["a"]);
        Assert.Null(o["b"]);
        Assert.Equal("wenige", o["anzahl"]);

        // 203 und 6 und ein Einzelner, wie bei den Antworten der ersten Zählung: Der Einzelne geht in der 6 auf.
        var zeilen = Enumerable.Repeat(new object?[] { "4", "AA" }, 203).Concat(Enumerable.Repeat(new object?[] { "4", "G" }, 6)).Append(["7", "X"]);
        var g = ((List<object?>)DsWinZaehlung.Gruppen(["type", "status"], zeilen)["zeilen"]!).Cast<Dictionary<string, object?>>().ToList();
        Assert.Equal(2, g.Count);
        Assert.Equal(203, g[0]["anzahl"]);
        Assert.Equal("AA", g[0]["status"]);
        Assert.Equal(7, g[1]["anzahl"]);
        Assert.Null(g[1]["type"]);
        Assert.Null(g[1]["status"]);
    }

    /// <summary>
    /// Die Maske "eHKP-Verwaltung": je Dokument Plannummer, Signier- und Versanddatum und ein Stand.
    /// 1 bis 8 genehmigt, 9 bis 16 abgelehnt, 17 bis 24 gesendet ohne Antwort, 25 bis 30 mit zwei Antworten,
    /// 31 bis 36 von Hand im Plan eingetragen, 37 bis 42 noch nicht versendet.
    /// </summary>
    void Maske()
    {
        var plaene = new List<string[]>();
        for (var i = 1; i <= 42; i++)
            plaene.Add(PlanZeile(5700 + i, antrag: "20261101", zuschuss: i <= 8 || i is >= 25 and <= 36 ? "20261110" : "",
                wna: i is >= 9 and <= 16 ? "J" : "N", antragnr: i <= 36 ? Nummer(i) : "", pat: (100 + i).ToString()));
        // Pläne ohne eHKP gehören nicht in die Gegenüberstellung.
        for (var i = 43; i <= 50; i++) plaene.Add(PlanZeile(5700 + i, antrag: "20200101", ehkp: "N", pat: (100 + i).ToString()));
        Plaene([.. plaene]);

        var antworten = new List<string[]>();
        for (var i = 1; i <= 8; i++) antworten.Add(AntwortZeile(i, "G"));
        for (var i = 9; i <= 16; i++) antworten.Add(AntwortZeile(i, "A"));
        // Zwei Antworten zu einem Dokument, verbunden über dessen Kennung: erst eine Ablehnung, später die Genehmigung.
        for (var i = 25; i <= 30; i++)
        {
            antworten.Add(AntwortZeile(i, "G", guid: "dok-" + i, datum: "20261112"));
            antworten.Add(AntwortZeile(100 + i, "A", guid: "dok-" + i, datum: "20261105"));
        }
        // Antworten eines anderen Verfahrens ohne Dokument.
        for (var i = 0; i < 6; i++) antworten.Add(AntwortZeile(200 + i, "G", type: "7"));
        Antworten(antworten);

        var dokumente = new List<string[]>();
        for (var i = 1; i <= 8; i++) dokumente.Add(DokumentZeile(i, pnr: (5700 + i).ToString(), status: "G", pkAntwort: i, pat: (100 + i).ToString()));
        // Die Antwort hängt hier über ANTINR an der Mailnummer.
        for (var i = 9; i <= 16; i++) dokumente.Add(DokumentZeile(i, pnr: (5700 + i).ToString(), status: "A", antinr: 9000 + i, pat: (100 + i).ToString()));
        for (var i = 17; i <= 24; i++) dokumente.Add(DokumentZeile(i, pnr: (5700 + i).ToString(), pat: (100 + i).ToString()));
        for (var i = 25; i <= 30; i++) dokumente.Add(DokumentZeile(i, pnr: (5700 + i).ToString(), status: "G", pat: (100 + i).ToString()));
        for (var i = 31; i <= 36; i++) dokumente.Add(DokumentZeile(i, pnr: (5700 + i).ToString(), status: "M", pat: (100 + i).ToString()));
        for (var i = 37; i <= 42; i++) dokumente.Add(DokumentZeile(i, pnr: (5700 + i).ToString(), status: "E", gesendet: "", pat: (100 + i).ToString()));
        // Dieselbe Plannummer bei einem anderen Patienten ist kein Treffer.
        for (var i = 1; i <= 6; i++) dokumente.Add(DokumentZeile(300 + i, pnr: (5700 + i).ToString(), pat: "9", type: "7"));
        Dokumente(dokumente);
    }

    [Fact]
    public void Die_Eintraege_eines_Quartals_stehen_je_Praxis_als_Zahl_da_und_je_Status_ohne_kleine_Zahl()
    {
        // Heute ist der 29.11.2026. Im laufenden Quartal 14 Einträge: 9 genehmigt, 2 abgelehnt, 3 versendet ohne Antwort.
        var dokumente = new List<string[]>();
        for (var i = 1; i <= 9; i++) dokumente.Add(DokumentZeile(i, status: "G", datum: "20261001"));
        for (var i = 10; i <= 11; i++) dokumente.Add(DokumentZeile(i, status: "A", datum: "20261117"));
        for (var i = 12; i <= 14; i++) dokumente.Add(DokumentZeile(i, datum: "20261129"));
        // Voriges Quartal bis zum letzten Tag, davor, und eines mit Datum nach heute im selben Quartal.
        for (var i = 15; i <= 22; i++) dokumente.Add(DokumentZeile(i, status: "G", datum: "20260930"));
        for (var i = 23; i <= 28; i++) dokumente.Add(DokumentZeile(i, status: "G", datum: "20260630"));
        for (var i = 29; i <= 34; i++) dokumente.Add(DokumentZeile(i, status: "G", datum: "20270101"));
        Dokumente(dokumente);
        Plaene();
        Antworten([]);

        var json = Json();
        Assert.DoesNotContain("2026", json);
        Assert.DoesNotContain("2027", json);
        using var doc = JsonDocument.Parse(json);
        KeineKleineZahl(doc.RootElement);
        var dok = doc.RootElement.GetProperty("dokumente");
        var quartal = Zeilen(dok, "quartal");
        Assert.Contains(quartal, g => Ist(g, "praxis", "1") && Ist(g, "type", "4") && Ist(g, "quartal", "aktuell") && Anzahl(g, 14));
        Assert.Contains(quartal, g => Ist(g, "praxis", "1") && Ist(g, "type", "4") && Ist(g, "quartal", "vorig") && Anzahl(g, 8));
        Assert.Contains(quartal, g => Ist(g, "praxis", "1") && Ist(g, "type", "4") && Ist(g, "quartal", "frueher") && Anzahl(g, 6));
        Assert.Contains(quartal, g => Ist(g, "praxis", "1") && Ist(g, "type", "4") && Ist(g, "quartal", "spaeter") && Anzahl(g, 6));
        var status = Zeilen(dok, "quartalStatus");
        Assert.Contains(status, g => Ist(g, "quartal", "aktuell") && Ist(g, "status", "G") && Ist(g, "antwortStatus", "kein") && Anzahl(g, 9));
        // Zwei abgelehnte und drei ohne Antwort stehen nicht einzeln da, die Summe bleibt.
        Assert.DoesNotContain(status, g => Ist(g, "status", "A") || Ist(g, "status", "V"));
        Assert.Equal(34, status.Sum(g => g.GetProperty("anzahl").GetInt32()));
    }

    [Fact]
    public void Dokumente_tragen_Plannummer_Stand_und_Rueckmeldung_wie_die_Maske_eHKP_Verwaltung()
    {
        Maske();
        var json = Json();
        Assert.DoesNotContain("Z77", json);
        Assert.DoesNotContain("Mark", json);
        Assert.DoesNotContain("57", json);
        using var doc = JsonDocument.Parse(json);
        var wurzel = doc.RootElement;
        KeineKleineZahl(wurzel);
        Assert.Equal(3, wurzel.GetProperty("fassung").GetInt32());
        Assert.Equal(1, wurzel.GetProperty("praxisordner").GetInt32());

        var dok = wurzel.GetProperty("dokumente");
        Assert.Equal(48, dok.GetProperty("aktiv").GetInt32());
        // Die Spalte "HKP": vier Ziffern, die mit demselben Patienten einen Plan treffen.
        Assert.Contains(Zeilen(dok, "form"), g => Ist(g, "type", "4") && Ist(g, "pnr", "form:9999") && Anzahl(g, 42));
        Assert.Contains(Zeilen(dok, "verbindung"), g => Ist(g, "type", "4") && Ist(g, "pnr", "plan") && Ist(g, "patient", true) && Anzahl(g, 42));
        Assert.Contains(Zeilen(dok, "verbindung"), g => Ist(g, "type", "7") && Ist(g, "pnr", "plannummer") && Ist(g, "patient", false) && Anzahl(g, 6));
        // Die Zählanzeige der Maske: Einträge mit Rückmeldung, und die Filter "zu versenden" und versendet.
        Assert.Contains(Zeilen(dok, "antwort"), g => Ist(g, "type", "4") && Ist(g, "antwort", true) && Anzahl(g, 22));
        Assert.Contains(Zeilen(dok, "antwort"), g => Ist(g, "type", "4") && Ist(g, "antwort", false) && Anzahl(g, 20));
        // Die Maske zeigt eine Praxis: dieselbe Zahl steht je Praxis noch einmal da.
        Assert.Contains(Zeilen(dok, "praxis"), g => Ist(g, "praxis", "1") && Ist(g, "type", "4") && Ist(g, "antwort", true) && Anzahl(g, 22));
        Assert.Contains(Zeilen(dok, "stand"), g => Ist(g, "type", "4") && Ist(g, "stand", "gesendet") && Anzahl(g, 36));
        Assert.Contains(Zeilen(dok, "stand"), g => Ist(g, "type", "4") && Ist(g, "stand", "signiert") && Anzahl(g, 6));
        // Mehrere Antworten zu einem Dokument zählen als ein Dokument mit zwei Antworten, nicht doppelt.
        Assert.Contains(Zeilen(dok, "gruppen"), g => Ist(g, "status", "G") && Ist(g, "antworten", "zwei") && Anzahl(g, 6));
        Assert.Contains(Zeilen(dok, "gruppen"), g => Ist(g, "status", "G") && Ist(g, "antworten", "eins") && Anzahl(g, 8));
        Assert.Contains(Zeilen(dok, "gruppen"), g => Ist(g, "status", "M") && Ist(g, "antworten", "kein") && Anzahl(g, 6));
        var zurAntwort = Zeilen(dok, "antwortVerbindung");
        Assert.Contains(zurAntwort, g => Ist(g, "pkAntwort", "passt") && Ist(g, "antinr", "leer") && Anzahl(g, 8));
        Assert.Contains(zurAntwort, g => Ist(g, "pkAntwort", "leer") && Ist(g, "antinr", "passt") && Anzahl(g, 8));
        Assert.Contains(zurAntwort, g => Ist(g, "pkAntwort", "leer") && Ist(g, "antinr", "leer") && Ist(g, "guid", true) && Anzahl(g, 6));
        // Der Stand des Dokuments gegen den Plan: Bei zwei Antworten gilt die spätere.
        var gegen = Zeilen(dok, "gegenPlan");
        Assert.Contains(gegen, g => Ist(g, "status", "G") && Ist(g, "antwortStatus", "G") && Ist(g, "zuschuss", true) && Ist(g, "wna", "N") && Anzahl(g, 14));
        Assert.Contains(gegen, g => Ist(g, "status", "A") && Ist(g, "antwortStatus", "A") && Ist(g, "zuschuss", false) && Ist(g, "wna", "J") && Anzahl(g, 8));
        // Von Hand eingetragen: Der Plan trägt die Genehmigung, eine Antwort gibt es nicht.
        Assert.Contains(gegen, g => Ist(g, "status", "M") && Ist(g, "antwortStatus", "kein") && Ist(g, "zuschuss", true) && Anzahl(g, 6));
        Assert.Equal(42, gegen.Sum(g => g.GetProperty("anzahl").GetInt32()));
        Assert.Equal(42, dok.GetProperty("jePlan").GetProperty("eins").GetInt32());

        var ant = wurzel.GetProperty("antworten");
        Assert.Equal(34, ant.GetProperty("aktiv").GetInt32());
        var weg = Zeilen(ant, "verbindung");
        Assert.Contains(weg, g => Ist(g, "status", "G") && Ist(g, "weg", "pkAntwort") && Ist(g, "dokumentType", "4") && Anzahl(g, 8));
        Assert.Contains(weg, g => Ist(g, "status", "A") && Ist(g, "weg", "antinr") && Anzahl(g, 8));
        Assert.Contains(weg, g => Ist(g, "weg", "guid") && Ist(g, "dokumente", "eins"));
        Assert.Contains(weg, g => Ist(g, "type", "7") && Ist(g, "dokumente", "kein") && Ist(g, "weg", "kein") && Anzahl(g, 6));
        // Die Reihenfolge folgt dem Datum, nicht der Lage in der Tabelle.
        Assert.Contains(Zeilen(ant, "folgen"), g => Ist(g, "von", "A") && Ist(g, "nach", "G") && Anzahl(g, 6));
        Assert.Equal(16, ant.GetProperty("jePlan").GetProperty("eins").GetInt32());
        Assert.Equal(6, ant.GetProperty("jePlan").GetProperty("zwei").GetInt32());

        // Je Plan: das maßgebliche Dokument und die maßgebliche Antwort gegen Zuschuss und Kennzeichen.
        var jePlan = Zeilen(wurzel.GetProperty("plaene"), "ehealth");
        Assert.Equal(42, jePlan.Sum(g => g.GetProperty("anzahl").GetInt32()));
        Assert.Contains(jePlan, g => Ist(g, "dokumentStatus", "G") && Ist(g, "antwortStatus", "G") && Ist(g, "zuschuss", true) && Ist(g, "antworten", "eins") && Anzahl(g, 8));
        Assert.Contains(jePlan, g => Ist(g, "dokumentStatus", "G") && Ist(g, "antwortStatus", "G") && Ist(g, "zuschuss", true) && Ist(g, "antworten", "zwei") && Anzahl(g, 6));
        Assert.Contains(jePlan, g => Ist(g, "dokumentStatus", "A") && Ist(g, "antwortStatus", "A") && Ist(g, "zuschuss", false) && Ist(g, "wna", "J") && Anzahl(g, 8));
        Assert.Contains(jePlan, g => Ist(g, "dokumentStatus", "M") && Ist(g, "antwortStatus", "kein") && Ist(g, "zuschuss", true) && Ist(g, "antworten", "kein") && Anzahl(g, 6));
        Assert.Contains(jePlan, g => Ist(g, "dokumentStatus", "V") && Ist(g, "antwortStatus", "kein") && Ist(g, "zuschuss", false) && Ist(g, "dokument", "gesendet") && Anzahl(g, 8));
        Assert.Contains(jePlan, g => Ist(g, "dokumentStatus", "E") && Ist(g, "dokument", "signiert") && Ist(g, "antragsnummer", false) && Anzahl(g, 6));
    }

    /// <summary>
    /// PlanR gibt die Antwort nur weiter, wenn es jeden Schlüssel und jedes Wort kennt. Diese Vorlage prüfen beide
    /// Seiten: hier, dass die Bridge genau sie liefert, in Start/src/pvsZaehlung.test.ts, dass PlanR sie durchlässt.
    /// Neu schreiben nach einer gewollten Änderung: Test mit PLANR_VORLAGE_SCHREIBEN=1 laufen lassen.
    /// </summary>
    [Fact]
    public void Die_Antwort_ist_die_Vorlage_an_der_PlanR_seine_Pruefung_misst()
    {
        Maske();
        var antwort = JsonNode.Parse(Json())!;
        var ordner = new DirectoryInfo(AppContext.BaseDirectory);
        while (ordner is not null && !File.Exists(Path.Combine(ordner.FullName, "Start", "src", "pvsZaehlung.ts"))) ordner = ordner.Parent;
        Assert.NotNull(ordner);
        var pfad = Path.Combine(ordner.FullName, "Start", "src", "testdaten", "pvsZaehlung.json");
        if (Environment.GetEnvironmentVariable("PLANR_VORLAGE_SCHREIBEN") == "1")
            File.WriteAllText(pfad, antwort.ToJsonString(new JsonSerializerOptions { WriteIndented = true }).ReplaceLineEndings("\n") + "\n");
        Assert.True(JsonNode.DeepEquals(antwort, JsonNode.Parse(File.ReadAllText(pfad))), "Die Antwort der Zählung weicht von Start/src/testdaten/pvsZaehlung.json ab.");
    }

    [Fact]
    public void Ein_storniertes_Dokument_ist_nicht_das_massgebliche_und_ein_Verweis_wird_gefunden()
    {
        // Je Plan zwei Dokumente: das erste storniert, das zweite verweist darauf und ist älter datiert als das stornierte.
        Plaene([.. Enumerable.Range(1, 8).Select(i => PlanZeile(i, antrag: "20261101", pat: (100 + i).ToString()))]);
        var dokumente = new List<string[]>();
        for (var i = 1; i <= 8; i++)
        {
            dokumente.Add(DokumentZeile(i, pnr: i.ToString(), status: "S", storno: "20261120", pat: (100 + i).ToString(), datum: "20261115"));
            dokumente.Add(DokumentZeile(50 + i, pnr: i.ToString(), status: "V", pat: (100 + i).ToString(), datum: "20261101", dokuref: "dok-" + i));
        }
        Dokumente(dokumente);

        using var doc = JsonDocument.Parse(Json());
        var dok = doc.RootElement.GetProperty("dokumente");
        Assert.Equal(8, dok.GetProperty("jePlan").GetProperty("zwei").GetInt32());
        Assert.Contains(Zeilen(dok, "stand"), g => Ist(g, "stand", "storniert") && Anzahl(g, 8));
        var bezug = Zeilen(dok, "bezug");
        Assert.Contains(bezug, g => Ist(g, "dokuref", "passt") && Ist(g, "bezugType", "4") && Ist(g, "verweise", "kein") && Anzahl(g, 8));
        Assert.Contains(bezug, g => Ist(g, "dokuref", "leer") && Ist(g, "verweise", "eins") && Anzahl(g, 8));
        var jePlan = Assert.Single(Zeilen(doc.RootElement.GetProperty("plaene"), "ehealth"));
        Assert.True(Ist(jePlan, "dokumentStatus", "V"));
        Assert.True(Ist(jePlan, "dokument", "gesendet"));
        KeineKleineZahl(doc.RootElement);
    }

    [Fact]
    public void Die_Antragsnummer_in_PNR_trifft_den_Plan_und_doppelte_Nummern_werden_nicht_geraten()
    {
        // 1 bis 6: PNR ist die Antragsnummer. 7 bis 12: Die Nummer steht nur als ursprüngliche am Plan.
        // 13 bis 18: Die Nummer ist doppelt vergeben. 19 bis 24: zu kurz für eine Antragsnummer und keine Plannummer.
        var plaene = new List<string[]>();
        for (var i = 1; i <= 6; i++) plaene.Add(PlanZeile(i, antrag: "20261101", antragnr: Nummer(i)));
        for (var i = 7; i <= 12; i++) plaene.Add(PlanZeile(i, antrag: "20261101", uantrag: Nummer(i)));
        plaene.Add(PlanZeile(13, antrag: "20261101", antragnr: Nummer(13)));
        plaene.Add(PlanZeile(14, antrag: "20261101", antragnr: Nummer(13)));
        Plaene([.. plaene]);
        var dokumente = new List<string[]>();
        for (var i = 1; i <= 12; i++) dokumente.Add(DokumentZeile(i, pnr: Nummer(i)));
        for (var i = 13; i <= 18; i++) dokumente.Add(DokumentZeile(i, pnr: Nummer(13)));
        for (var i = 19; i <= 24; i++) dokumente.Add(DokumentZeile(i, pnr: "kurz"));
        Dokumente(dokumente);

        using var doc = JsonDocument.Parse(Json());
        var verbindung = Zeilen(doc.RootElement.GetProperty("dokumente"), "verbindung");
        foreach (var art in new[] { "antragsnummer", "ursprung", "mehrere", "kein" })
            Assert.Contains(verbindung, g => Ist(g, "pnr", art) && Anzahl(g, 6));
        Assert.Equal(4, verbindung.Count);
        Assert.Equal(12, Zeilen(doc.RootElement.GetProperty("dokumente"), "gegenPlan").Sum(g => g.GetProperty("anzahl").GetInt32()));
        KeineKleineZahl(doc.RootElement);
    }

    [Fact]
    public void Die_Anhaenge_werden_nicht_gelesen()
    {
        Maske();
        var mit = Json();
        // Ohne die Memo-Dateien kommt dieselbe Antwort heraus: Die Zählung öffnet sie nicht.
        File.Delete(Path.Combine(_daten, "GUIDDAT.FPT"));
        File.Delete(Path.Combine(_daten, "EHEALTHANT.FPT"));
        Assert.Equal(mit, Json());
    }

    [Fact]
    public void Eine_zu_grosse_Tabelle_wird_nicht_gelesen_sondern_gemeldet()
    {
        Maske();
        var groesse = new FileInfo(Path.Combine(_daten, "GUIDDAT.DBF")).Length;
        Assert.True(groesse > new FileInfo(Path.Combine(_daten, "EHEALTHANT.DBF")).Length);
        Assert.True(groesse > new FileInfo(Path.Combine(_daten, "PRAX1", "HKPPLAN.DBF")).Length);

        using var doc = JsonDocument.Parse(Json(hoechstens: groesse - 1));
        var kopf = Kopf(doc.RootElement, "GUIDDAT");
        Assert.True(kopf.GetProperty("vorhanden").GetBoolean());
        Assert.True(kopf.GetProperty("zuGross").GetBoolean());
        Assert.Equal(0, kopf.GetProperty("saetze").GetInt32());
        // Der Aufbau der Tabelle steht trotzdem da.
        Assert.Contains(kopf.GetProperty("felder").EnumerateArray(), f => f.GetProperty("feld").GetString() == "PNR" && f.GetProperty("laenge").GetInt32() == 50);
        Assert.Equal(0, doc.RootElement.GetProperty("dokumente").GetProperty("aktiv").GetInt32());
        Assert.False(Kopf(doc.RootElement, "EHEALTHANT").GetProperty("zuGross").GetBoolean());
        Assert.Equal(34, doc.RootElement.GetProperty("antworten").GetProperty("aktiv").GetInt32());
        Assert.Equal(50, doc.RootElement.GetProperty("plaene").GetProperty("aktiv").GetInt32());

        using var genau = JsonDocument.Parse(Json(hoechstens: groesse));
        Assert.False(Kopf(genau.RootElement, "GUIDDAT").GetProperty("zuGross").GetBoolean());
        Assert.Equal(48, genau.RootElement.GetProperty("dokumente").GetProperty("aktiv").GetInt32());
    }

    [Fact]
    public void Nach_der_Zeitgrenze_bricht_die_Zaehlung_ab()
    {
        Maske();
        Assert.Throws<TimeoutException>(() => DsWinZaehlung.Zaehlen(_daten, null, Enc, Heute, TimeSpan.FromTicks(-1)));
    }

    [Fact]
    public void Der_Kopf_nennt_die_uebrigen_Felder_nur_nach_Art_und_Laenge()
    {
        Maske();
        using var doc = JsonDocument.Parse(Json());
        var kopf = Kopf(doc.RootElement, "GUIDDAT");
        Assert.Contains(kopf.GetProperty("felder").EnumerateArray(), f => f.GetProperty("feld").GetString() == "SIGNDATE" && f.GetProperty("art").GetString() == "D");
        Assert.Contains(kopf.GetProperty("fehlen").EnumerateArray(), f => f.GetString() == "STORNOREF");
        // SIGNTIME und BETREFF kennt die Zählung nicht beim Namen.
        Assert.Equal(2, kopf.GetProperty("weitereFelder").GetInt32());
        var weitere = kopf.GetProperty("weitere").EnumerateArray().ToList();
        Assert.Equal(2, weitere.Count);
        // Beim Plan steht nur die Zahl der übrigen Felder.
        Assert.Equal(6, Kopf(doc.RootElement, "HKPPLAN").GetProperty("weitereFelder").GetInt32());
        Assert.Empty(Kopf(doc.RootElement, "HKPPLAN").GetProperty("weitere").EnumerateArray());
        Assert.Equal("C", weitere[0].GetProperty("art").GetString());
        Assert.Equal(6, weitere[0].GetProperty("laenge").GetInt32());
        Assert.Equal(100, weitere[1].GetProperty("laenge").GetInt32());
        Assert.All(weitere, f => Assert.Equal(2, f.EnumerateObject().Count()));
    }

    [Fact]
    public void Nur_erlaubte_Praxen_werden_gezaehlt_und_fehlende_Tabellen_sind_kein_Fehler()
    {
        Plaene([.. Enumerable.Range(1, 6).Select(i => PlanZeile(i, antrag: "20261101"))]);
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX2", "HKPPLAN.DBF"), Plan, [.. Enumerable.Range(1, 9).Select(i => PlanZeile(i, antrag: "20261101"))]);
        Dokumente(Enumerable.Range(1, 7).Select(i => DokumentZeile(i)));

        using var alle = JsonDocument.Parse(Json());
        Assert.Equal(15, alle.RootElement.GetProperty("plaene").GetProperty("aktiv").GetInt32());
        Assert.Equal(7, alle.RootElement.GetProperty("dokumente").GetProperty("aktiv").GetInt32());
        Assert.False(Kopf(alle.RootElement, "EHEALTHANT").GetProperty("vorhanden").GetBoolean());
        Assert.Equal(0, alle.RootElement.GetProperty("antworten").GetProperty("aktiv").GetInt32());
        using var eine = JsonDocument.Parse(Json([2]));
        Assert.Equal(9, eine.RootElement.GetProperty("plaene").GetProperty("aktiv").GetInt32());
        // Die Dokumente gehören zu Praxis 1.
        Assert.Equal(0, eine.RootElement.GetProperty("dokumente").GetProperty("aktiv").GetInt32());
        Assert.Equal(0, Kopf(eine.RootElement, "GUIDDAT").GetProperty("saetze").GetInt32());
        using var keine = JsonDocument.Parse(Json([]));
        Assert.Equal(0, keine.RootElement.GetProperty("plaene").GetProperty("aktiv").GetInt32());
    }

    [Fact]
    public void Abgerechnete_und_geloeschte_Plaene_bleiben_erkennbar()
    {
        var zeilen = Enumerable.Range(1, 6).Select(i => PlanZeile(i, antrag: "20240101", zuschuss: "20240110", abrech: "20240301")).ToList();
        var weg = PlanZeile(7, antrag: "20240101");
        weg[^1] = "J";
        zeilen.Add(weg);
        Plaene([.. zeilen]);

        using var doc = JsonDocument.Parse(Json());
        var plaene = doc.RootElement.GetProperty("plaene");
        Assert.Equal(6, plaene.GetProperty("aktiv").GetInt32());
        var g = Assert.Single(Zeilen(plaene, "gruppen"));
        Assert.True(g.GetProperty("abrechnung").GetBoolean());
        Assert.Equal("bis3Jahre", g.GetProperty("alter").GetString());
        var kopf = Kopf(doc.RootElement, "HKPPLAN");
        // Gezählt werden die geltenden Sätze. Ein einzelner gelöschter steht nicht als Zahl da.
        Assert.Equal(6, kopf.GetProperty("saetze").GetInt32());
        Assert.Equal("wenige", kopf.GetProperty("geloescht").GetString());
        Assert.Contains(kopf.GetProperty("felder").EnumerateArray(), f => f.GetProperty("feld").GetString() == "WNA" && f.GetProperty("art").GetString() == "C" && f.GetProperty("laenge").GetInt32() == 1);
        Assert.Contains(kopf.GetProperty("fehlen").EnumerateArray(), f => f.GetString() == "GA");
    }

    DsWinConnector Connector()
    {
        TestDbf.Schreiben(Path.Combine(_daten, "patient.dbf"), [("PATNR", 'C', 5), ("NAME", 'C', 25), ("VORNAME", 'C', 25), ("GEBDATP", 'D', 8)],
            [["    3", "Marknachname", "Markvorname", "19630417"]]);
        return new DsWinConnector(_wurzel, enableWrite: false, encoding: Enc);
    }

    static readonly Dictionary<string, string> OhneKopf = [];

    [Fact]
    public void Die_Zaehlung_haelt_die_Lesesperre_nicht_und_wartet_nicht_auf_sie()
    {
        Maske();
        var connector = Connector();
        var sperre = typeof(DsWinConnector).GetField("_sourceLock", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(connector)!;
        using var gesperrt = new ManualResetEventSlim();
        using var frei = new ManualResetEventSlim();
        var halter = Task.Run(() =>
        {
            lock (sperre)
            {
                gesperrt.Set();
                frei.Wait(TimeSpan.FromSeconds(30));
            }
        });
        Assert.True(gesperrt.Wait(TimeSpan.FromSeconds(10)));
        try
        {
            // Ein anderer Leseauftrag steht an der Sperre.
            var patient = Task.Run(() => connector.Rufen("GET", "/health", null, OhneKopf, 1000));
            Assert.False(patient.Wait(TimeSpan.FromMilliseconds(300)));
            // Die Zählung läuft trotzdem durch.
            var zaehlung = Task.Run(() => connector.Rufen("GET", "/hkps/zaehlung/ehealth", null, OhneKopf, 1000));
            Assert.True(zaehlung.Wait(TimeSpan.FromSeconds(20)));
            Assert.Equal(200, zaehlung.Result.Status);
            Assert.Equal(3, zaehlung.Result.Daten["fassung"]);
            frei.Set();
            Assert.True(patient.Wait(TimeSpan.FromSeconds(10)));
            Assert.Equal(200, patient.Result.Status);
        }
        finally
        {
            frei.Set();
            halter.Wait(TimeSpan.FromSeconds(10));
        }
    }

    [Fact]
    public void Nur_eine_Zaehlung_zugleich_und_der_alte_Pfad_ist_weg()
    {
        Maske();
        var connector = Connector();
        var sperre = typeof(DsWinConnector).GetField("_zaehlLock", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(connector)!;
        using var gesperrt = new ManualResetEventSlim();
        using var frei = new ManualResetEventSlim();
        var halter = Task.Run(() =>
        {
            lock (sperre)
            {
                gesperrt.Set();
                frei.Wait(TimeSpan.FromSeconds(30));
            }
        });
        Assert.True(gesperrt.Wait(TimeSpan.FromSeconds(10)));
        try
        {
            var zweite = connector.Rufen("GET", "/hkps/zaehlung/ehealth", null, OhneKopf, 1000);
            Assert.Equal(409, zweite.Status);
        }
        finally
        {
            frei.Set();
            halter.Wait(TimeSpan.FromSeconds(10));
        }
        Assert.Equal(200, connector.Rufen("GET", "/hkps/zaehlung/ehealth", null, OhneKopf, 1000).Status);
        Assert.Equal(400, connector.Rufen("GET", "/hkps/zaehlung/ehealth?praxis=1", null, OhneKopf, 1000).Status);
        // Die schwere Fassung mit den Anhängen gibt es nicht mehr.
        Assert.Equal(404, connector.Rufen("GET", "/hkps/zaehlung", null, OhneKopf, 1000).Status);
    }

    [Fact]
    public void Nur_die_Praxen_aus_dem_Kopf_des_Auftrags_werden_gezaehlt()
    {
        Maske();
        var connector = Connector();
        var (status, daten) = connector.Rufen("GET", "/hkps/zaehlung/ehealth", null, new Dictionary<string, string> { ["X-DSWin-Praxen"] = "2" }, 1000);
        Assert.Equal(200, status);
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(daten));
        Assert.Equal(0, doc.RootElement.GetProperty("plaene").GetProperty("aktiv").GetInt32());
        Assert.Equal(0, doc.RootElement.GetProperty("dokumente").GetProperty("aktiv").GetInt32());
    }
}
