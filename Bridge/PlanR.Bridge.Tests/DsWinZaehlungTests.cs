using System.Text;
using System.Text.Json;
using PlanR.Bridge.Dampsoft;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>
/// Die Zählabfrage gibt nur Anzahlen, feste Wörter und kurze Kennzeichen aus, und keine Anzahl zwischen 1 und 4.
/// Erfundene Daten; die Namen, Nummern und Geburtsdaten hier sind Marken, die in keiner Antwort auftauchen dürfen.
/// </summary>
public sealed class DsWinZaehlungTests : IDisposable
{
    const string Enc = "cp1252";
    static readonly DateOnly Heute = new(2026, 11, 29);
    readonly string _daten = Path.Combine(Path.GetTempPath(), "planr-zaehlung-" + Guid.NewGuid().ToString("N"));

    public DsWinZaehlungTests() => DbfTabelle.CacheLeeren();

    public void Dispose()
    {
        DbfTabelle.CacheLeeren();
        try { Directory.Delete(_daten, true); } catch { /* Temp räumt Windows */ }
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

    static readonly (string, char, int)[] Ehkp =
        [("HKPNR", 'N', 6), ("EHKP_ID", 'C', 100), ("STATUS", 'N', 2), ("PLAN_OK", 'C', 1), ("PA_OK", 'C', 1), ("DEL", 'C', 1)];

    static readonly (string, char, int)[] Verlauf =
        [("DATUM", 'D', 8), ("UHRZEIT", 'N', 4), ("HKPNR", 'N', 6), ("STATUS", 'N', 2), ("DEL", 'C', 1)];

    static readonly (string, char, int)[] Antwort =
    [
        ("GUID", 'C', 65), ("DATUM", 'D', 8), ("TYPE", 'N', 2), ("SUBTYPE", 'N', 2), ("PLANNR", 'C', 8),
        ("PRAXIS", 'C', 1), ("MAILBODY", 'C', 60), ("STATUS", 'C', 6), ("VERARB", 'C', 1),
    ];

    /// <summary>Wie in DS-Win: Der Inhalt der Antwort steht in Memos, die Plannummer bleibt leer.</summary>
    static readonly (string, char, int)[] AntwortMemo =
    [
        ("PK", 'N', 8), ("EMLINR", 'N', 10), ("GUID", 'C', 65), ("DATUM", 'D', 8), ("ZEIT", 'C', 6), ("TYPE", 'N', 2), ("SUBTYPE", 'N', 2),
        ("PLANNR", 'C', 8), ("PRAXIS", 'C', 1), ("DATA", 'M', 4), ("MAILBODY", 'M', 4), ("STATUS", 'C', 6), ("VERARB", 'C', 1),
    ];

    static string[] AntwortZeile(int pk, string status, string data = "", string mail = "", string datum = "20261110", string zeit = "101500", string type = "4") =>
        [pk.ToString(), (9000 + pk).ToString(), "kennung-" + pk, datum, zeit, type, "0", "", "1", data, mail, status, "J"];

    static readonly (string, char, int)[] Dokument =
    [
        ("GUID", 'C', 65), ("PATNR", 'C', 5), ("DATUM", 'D', 8), ("TYPE", 'N', 2), ("SUBTYPE", 'N', 2), ("PRAXIS", 'C', 1), ("PNR", 'C', 50),
        ("DATA", 'M', 4), ("STATUS", 'C', 6), ("SIGNDATE", 'D', 8), ("SENDEDAT", 'D', 8), ("EMLINR", 'N', 6), ("ANTINR", 'N', 6),
        ("STORNDAT", 'D', 8), ("GELESEN", 'C', 1), ("PK_ANTWORT", 'N', 8), ("BETREFF", 'C', 100), ("ERRORMSG", 'M', 4), ("ARCHIV", 'C', 1),
    ];

    static string[] DokumentZeile(int nr, string pnr = "", string data = "", string status = "V", string gesendet = "20261102", string storno = "",
        int pkAntwort = 0, string pat = "4711", string type = "4") =>
        ["dok-" + nr, pat.PadLeft(5), "20261101", type, "0", "1", pnr, data, status, "20261101", gesendet, "", "", storno, "J",
            pkAntwort > 0 ? pkAntwort.ToString() : "", "Marknachname Markvorname", "", "N"];

    static string Nummer(int i) => "Z77" + (123456789012345 + i);

    static string Xml(int i) => $"<?xml version=\"1.0\"?><Antwort><Name>Marknachname</Name><Antragsnummer>{Nummer(i)}</Antragsnummer></Antwort>";

    static string Mail(int i) =>
        "Return-Path: <kasse@example.invalid>\r\nSubject: Marknachname\r\nContent-Type: multipart/mixed\r\n\r\n--grenze\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        + Convert.ToBase64String(Encoding.ASCII.GetBytes(Xml(i) + new string(' ', 40)), Base64FormattingOptions.InsertLineBreaks) + "\r\n--grenze--\r\n";

    void Plaene(params string[][] zeilen) => TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN.DBF"), Plan, zeilen);

    string Json(HashSet<int>? praxen = null, TimeSpan? memoZeit = null) =>
        JsonSerializer.Serialize(DsWinZaehlung.Zaehlen(_daten, praxen, Enc, Heute, memoZeit));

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

    static JsonElement Zeilen(JsonElement gruppen) => gruppen.GetProperty("zeilen");

    static bool Ist(JsonElement zeile, string merkmal, string wert) =>
        zeile.GetProperty(merkmal).ValueKind == JsonValueKind.String && zeile.GetProperty(merkmal).GetString() == wert;

    static bool Ist(JsonElement zeile, string merkmal, bool wert) =>
        zeile.GetProperty(merkmal).ValueKind == (wert ? JsonValueKind.True : JsonValueKind.False);

    [Fact]
    public void Namen_Nummern_und_Geburtsdaten_koennen_nicht_in_der_Antwort_stehen()
    {
        // Jede Spalte trägt eine Marke, auch die Kennzeichen-Spalten, in denen so etwas nie stehen sollte.
        var zeilen = new List<string[]>();
        for (var i = 0; i < 12; i++)
            zeilen.Add(PlanZeile(830000 + i, antrag: "20260913", zuschuss: i % 2 == 0 ? "20260921" : "", wna: i % 3 == 0 ? "J" : "N",
                status: "Mark" + i, antragnr: Nummer(i), pat: (4700 + i).ToString(), name: "Marknachname" + i));
        Plaene([.. zeilen]);
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN2.DBF"),
            [("HKPNR", 'N', 6), ("ANTRAGNR", 'C', 30), ("E_DATUM", 'D', 8), ("G_DATUM", 'D', 8)],
            [["830000", Nummer(0), "20260913", "20260921"]]);
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "EHKP.DBF"), Ehkp,
            [.. Enumerable.Range(0, 12).Select(i => new[] { (830000 + i).ToString(), "Marknachname-4711-19630417", (i % 4).ToString(), "J", "N", "" })]);
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "EHKPSTATUS.DBF"), Verlauf,
            [.. Enumerable.Range(0, 12).SelectMany(i => new[]
            {
                new[] { "20260913", "0915", (830000 + i).ToString(), "1", "" },
                new[] { "20260921", "1432", (830000 + i).ToString(), (i % 4).ToString(), "" },
            })]);
        TestDbf.Schreiben(Path.Combine(_daten, "EHEALTHANT.DBF"), AntwortMemo,
            [.. Enumerable.Range(0, 12).Select(i => new[]
            {
                (4711 + i).ToString(), (830000 + i).ToString(), "kennung-marknachname-4711", "20260921", "143200", "2", (i % 2).ToString(), (830000 + i).ToString(), "1",
                Xml(i), Mail(i), "Mark" + i, "J",
            })]);
        TestDbf.Schreiben(Path.Combine(_daten, "EHEALTHANT_SWS.DBF"), Antwort,
            [.. Enumerable.Range(0, 12).Select(i => new[]
            {
                "kennung-marknachname-4711", "20260921", "2", (i % 2).ToString(), (830000 + i).ToString(), "1",
                "Marknachname Markvorname 17.04.1963 " + Nummer(i), "Mark" + i, "J",
            })]);
        // PNR trägt hier abwechselnd Antragsnummer, Plannummer, Patientennummer und einen Namen.
        TestDbf.Schreiben(Path.Combine(_daten, "GUIDDAT.DBF"), Dokument,
            [.. Enumerable.Range(0, 12).Select(i => DokumentZeile(i,
                pnr: (i % 4) switch { 0 => Nummer(i), 1 => (830000 + i).ToString(), 2 => "47", _ => "Marknachname" },
                data: Xml(i), status: "Mark" + i, pkAntwort: 4711 + i, pat: (4700 + i).ToString()))]);
        TestDbf.Schreiben(Path.Combine(_daten, "GUIDDAT_SWS.DBF"), Dokument,
            [.. Enumerable.Range(0, 12).Select(i => DokumentZeile(i, pnr: "47", data: Xml(i), status: "Mark" + i, pat: (4700 + i).ToString()))]);

        var json = Json();
        foreach (var marke in new[]
        {
            "Mark", "mark", "4711", "4700", "4701", "8300", "830", "Z77", "771234", "1234567", "1963", "0417", "17.04",
            "2026", "0913", "0921", "1003", "1101", "1102", "09-13", "09-21", "0915", "1432", "kennung", "dok-", "Beispiel", "example", "47\"",
        })
            Assert.DoesNotContain(marke, json);

        using var doc = JsonDocument.Parse(json);
        var erlaubt = new HashSet<string>(StringComparer.Ordinal)
        {
            "leer", "kein", "fehlt", "breit", "unlesbar", "ohne", "bis3Monate", "bis1Jahr", "bis3Jahre", "aelter", "wenige", "fastAlle",
            "HKPPLAN", "HKPPLAN2", "EHKP", "EHKPSTATUS", "EHEALTHANT", "EHEALTHANT_SWS", "GUIDDAT", "GUIDDAT_SWS", "LETZTER",
            "abrechnung", "zuschuss", "antrag", "wna", "ehkp", "ehkpStatus", "antragsnummer", "ursprung", "eingliederung",
            "gutachter", "alter", "von", "nach", "letzterVerlauf", "type", "subtype", "status", "verarb",
            "data", "mailbody", "treffer", "stand", "antwort", "fehler", "pnr", "inhalt", "patient", "pkAntwort", "antinr", "emlinr", "guid",
            "antwortStatus", "antwortType", "dokument", "dokumentStatus",
            "offen", "ohneDatei", "xml", "json", "pdf", "zip", "mail", "base64", "text", "binaer", "passt", "mehrere", "plan", "plannummer",
            "erstellt", "signiert", "gesendet", "storniert",
        };
        var feldnamen = new HashSet<string>(StringComparer.Ordinal)
        {
            "STATUS", "WNA", "EHKP", "EXML", "SEND", "GA", "GUEB", "HKP24", "PLAN_OK", "PA_OK", "TYPE", "SUBTYPE", "VERARB",
            "ANTRAG", "ZUSCHUSS", "EINGLIED", "ABRECH", "GUTACHTER", "USCHRIFT", "LETZTEAEND", "ANTRAGNR", "UANTRAG",
            "MITNR", "UMITNR", "URHKPNR", "E_DATUM", "G_DATUM", "HKPNR", "EHKP_ID", "DATUM", "PLANNR", "PRAXIS",
            "GUID", "EMLINR", "DATA", "MAILBODY", "EXTFILE", "GELESEN", "ARCHIV", "EPASTATUS", "GTYPE", "BEKVART", "KIMINDEX", "PVSWECHSEL",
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
            Assert.True(name.All(char.IsAsciiLetter) || name is "plaene2" or "antworten2" or "dokumente2", $"Unerwarteter Schlüssel: {name}");
        KeineKleineZahl(doc.RootElement);
        // Die Marken wurden gelesen: Die Memos sind gefunden und durchsucht, sonst bewiese der Test nichts.
        var memo = Zeilen(doc.RootElement.GetProperty("antworten").GetProperty("memo")).EnumerateArray().ToList();
        Assert.Contains(memo, g => Ist(g, "data", "xml") && Ist(g, "mailbody", "mail") && g.GetProperty("anzahl").GetInt32() == 12);
        Assert.Contains(Zeilen(doc.RootElement.GetProperty("antworten").GetProperty("gegenPlan")).EnumerateArray(), g => Ist(g, "treffer", "antragsnummer"));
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
        var gruppen = Zeilen(plaene.GetProperty("gruppen")).EnumerateArray().ToList();
        Assert.Equal(16, gruppen.Sum(g => g.GetProperty("anzahl").GetInt32()));
        var gross = gruppen.Single(g => g.GetProperty("anzahl").GetInt32() == 7);
        Assert.Equal("N", gross.GetProperty("wna").GetString());
        Assert.True(gross.GetProperty("antrag").GetBoolean());
        Assert.False(gross.GetProperty("zuschuss").GetBoolean());
        Assert.Equal("bis3Monate", gross.GetProperty("alter").GetString());
        // Der Rest von 3 nimmt die kleinste übrige Gruppe auf: 9 ohne jedes Merkmal, die 3 ist nicht mehr auszurechnen.
        var rest = gruppen.Single(g => g.GetProperty("anzahl").GetInt32() == 9);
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

    [Fact]
    public void Staende_Verlauf_und_Antworten_werden_gezaehlt()
    {
        Plaene([.. Enumerable.Range(1, 12).Select(i => PlanZeile(i, antrag: "20261101", zuschuss: i <= 6 ? "20261110" : "", wna: i > 6 ? "J" : "N"))]);
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "EHKP.DBF"), Ehkp,
            [.. Enumerable.Range(1, 12).Select(i => new[] { i.ToString(), "id", i <= 6 ? "3" : "4", "J", "N", "" })]);
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "EHKPSTATUS.DBF"), Verlauf,
            [.. Enumerable.Range(1, 12).SelectMany(i => new[]
            {
                new[] { "20261110", "1000", i.ToString(), i <= 6 ? "3" : "4", "" },
                new[] { "20261101", "0900", i.ToString(), "1", "" },
            })]);
        TestDbf.Schreiben(Path.Combine(_daten, "EHEALTHANT.DBF"), Antwort,
            [.. Enumerable.Range(1, 12).Select(i => new[] { "g", "20261110", "2", i <= 6 ? "1" : "0", i.ToString(), "1", "", "", "J" })]);

        using var doc = JsonDocument.Parse(Json());
        var wurzel = doc.RootElement;
        Assert.Equal(2, wurzel.GetProperty("fassung").GetInt32());
        Assert.Equal(5, wurzel.GetProperty("mindestzahl").GetInt32());
        Assert.Equal(1, wurzel.GetProperty("praxisordner").GetInt32());

        var gruppen = Zeilen(wurzel.GetProperty("plaene").GetProperty("gruppen")).EnumerateArray().ToList();
        Assert.Equal(2, gruppen.Count);
        Assert.Contains(gruppen, g => g.GetProperty("wna").GetString() == "J" && g.GetProperty("ehkpStatus").GetString() == "4" && !g.GetProperty("zuschuss").GetBoolean());
        Assert.Contains(gruppen, g => g.GetProperty("wna").GetString() == "N" && g.GetProperty("ehkpStatus").GetString() == "3" && g.GetProperty("zuschuss").GetBoolean());

        var verlauf = wurzel.GetProperty("verlauf");
        Assert.Equal(24, verlauf.GetProperty("aktiv").GetInt32());
        Assert.Equal(12, verlauf.GetProperty("eintraegeJePlan").GetProperty("zwei").GetInt32());
        // Die Reihenfolge folgt Datum und Uhrzeit, nicht der Lage in der Datei.
        var folgen = Zeilen(verlauf.GetProperty("folgen")).EnumerateArray().ToList();
        Assert.Contains(folgen, g => g.GetProperty("von").GetString() == "1" && g.GetProperty("nach").GetString() == "3" && g.GetProperty("anzahl").GetInt32() == 6);
        Assert.Contains(folgen, g => g.GetProperty("von").GetString() == "1" && g.GetProperty("nach").GetString() == "4" && g.GetProperty("anzahl").GetInt32() == 6);
        var gegen = Zeilen(verlauf.GetProperty("ehkpGegenVerlauf")).EnumerateArray().ToList();
        Assert.All(gegen, g => Assert.Equal(g.GetProperty("ehkpStatus").GetString(), g.GetProperty("letzterVerlauf").GetString()));

        var antworten = wurzel.GetProperty("antworten");
        Assert.Equal(12, antworten.GetProperty("aktiv").GetInt32());
        Assert.Equal(12, antworten.GetProperty("mitPlan").GetInt32());
        Assert.Equal(12, antworten.GetProperty("antwortenJePlan").GetProperty("eins").GetInt32());
        var ant = Zeilen(antworten.GetProperty("gruppen")).EnumerateArray().ToList();
        Assert.Contains(ant, g => g.GetProperty("subtype").GetString() == "0" && g.GetProperty("ehkpStatus").GetString() == "4" && g.GetProperty("anzahl").GetInt32() == 6);

        var tabellen = wurzel.GetProperty("tabellen").EnumerateArray().ToList();
        var plan = tabellen.Single(t => t.GetProperty("tabelle").GetString() == "HKPPLAN");
        Assert.True(plan.GetProperty("vorhanden").GetBoolean());
        Assert.Contains(plan.GetProperty("felder").EnumerateArray(), f => f.GetProperty("feld").GetString() == "WNA" && f.GetProperty("art").GetString() == "C" && f.GetProperty("laenge").GetInt32() == 1);
        Assert.Contains(plan.GetProperty("fehlen").EnumerateArray(), f => f.GetString() == "GA");
        Assert.False(tabellen.Single(t => t.GetProperty("tabelle").GetString() == "HKPPLAN2").GetProperty("vorhanden").GetBoolean());
        Assert.False(tabellen.Single(t => t.GetProperty("tabelle").GetString() == "GUIDDAT").GetProperty("vorhanden").GetBoolean());
        Assert.Equal(0, wurzel.GetProperty("dokumente").GetProperty("aktiv").GetInt32());
        KeineKleineZahl(wurzel);
    }

    [Fact]
    public void Antworten_und_Dokumente_finden_ihren_Plan_ueber_die_Antragsnummer_und_zeigen_den_Stand_gegen_den_Plan()
    {
        // 1 bis 8: genehmigt, Antwort G als XML. 9 bis 16: abgelehnt und verarbeitet, Antwort A als Mail mit Anhang.
        // 17 bis 24: gesendet, noch keine Antwort. 25 bis 32: nie versendet, kein Dokument.
        var plaene = new List<string[]>();
        for (var i = 1; i <= 32; i++)
            plaene.Add(PlanZeile(i, antrag: "20261101", zuschuss: i <= 8 ? "20261110" : "", wna: i is > 8 and <= 16 ? "J" : "N",
                antragnr: i <= 24 ? Nummer(i) : ""));
        Plaene([.. plaene]);
        var antworten = new List<string[]>();
        for (var i = 1; i <= 8; i++) antworten.Add(AntwortZeile(i, "G", data: Xml(i)));
        for (var i = 9; i <= 16; i++) antworten.Add(AntwortZeile(i, "A", mail: Mail(i)));
        // Zu 1 bis 8 kam vorher eine Eingangsbestätigung: Die spätere Antwort zählt.
        for (var i = 1; i <= 8; i++) antworten.Add(AntwortZeile(100 + i, "E", data: Xml(i), datum: "20261105"));
        // Fremde Antworten ohne Plan.
        for (var i = 0; i < 6; i++) antworten.Add(AntwortZeile(200 + i, "G", data: "<Antwort><Antragsnummer>Z99999999999999999</Antragsnummer></Antwort>", type: "7"));
        TestDbf.Schreiben(Path.Combine(_daten, "EHEALTHANT.DBF"), AntwortMemo, [.. antworten]);
        var dokumente = new List<string[]>();
        // 1 bis 8: PNR ist die Plannummer desselben Patienten, die Antwort hängt am Dokument.
        for (var i = 1; i <= 8; i++) dokumente.Add(DokumentZeile(i, pnr: i.ToString(), pkAntwort: i));
        // 9 bis 16: PNR leer, die Antragsnummer steht im Dokument.
        for (var i = 9; i <= 16; i++) dokumente.Add(DokumentZeile(i, data: Xml(i), pkAntwort: i));
        // 17 bis 24: PNR ist die Antragsnummer.
        for (var i = 17; i <= 24; i++) dokumente.Add(DokumentZeile(i, pnr: Nummer(i)));
        // Dieselbe Plannummer bei einem anderen Patienten ist kein Treffer.
        for (var i = 25; i <= 30; i++) dokumente.Add(DokumentZeile(i, pnr: i.ToString(), pat: "9", gesendet: "", type: "7"));
        TestDbf.Schreiben(Path.Combine(_daten, "GUIDDAT.DBF"), Dokument, [.. dokumente]);

        var json = Json();
        Assert.DoesNotContain("Z77", json);
        Assert.DoesNotContain("Mark", json);
        using var doc = JsonDocument.Parse(json);
        var wurzel = doc.RootElement;
        KeineKleineZahl(wurzel);

        var ant = wurzel.GetProperty("antworten");
        Assert.True(ant.GetProperty("sucheVollstaendig").GetBoolean());
        Assert.Equal(24, ant.GetProperty("gesuchteNummern").GetInt32());
        Assert.Equal(0, ant.GetProperty("mitPlan").GetInt32());
        var gegen = Zeilen(ant.GetProperty("gegenPlan")).EnumerateArray().ToList();
        Assert.Contains(gegen, g => Ist(g, "status", "G") && Ist(g, "treffer", "antragsnummer") && Ist(g, "zuschuss", true) && Ist(g, "wna", "N") && g.GetProperty("anzahl").GetInt32() == 8);
        Assert.Contains(gegen, g => Ist(g, "status", "A") && Ist(g, "treffer", "antragsnummer") && Ist(g, "zuschuss", false) && Ist(g, "wna", "J") && g.GetProperty("anzahl").GetInt32() == 8);
        Assert.Contains(gegen, g => Ist(g, "status", "G") && Ist(g, "treffer", "kein") && Ist(g, "zuschuss", "kein") && g.GetProperty("anzahl").GetInt32() == 6);
        var memo = Zeilen(ant.GetProperty("memo")).EnumerateArray().ToList();
        Assert.Contains(memo, g => Ist(g, "data", "leer") && Ist(g, "mailbody", "mail") && g.GetProperty("anzahl").GetInt32() == 8);
        Assert.Contains(memo, g => Ist(g, "type", "4") && Ist(g, "data", "xml") && Ist(g, "mailbody", "leer") && g.GetProperty("anzahl").GetInt32() == 16);
        Assert.Equal(8, ant.GetProperty("verbunden").GetProperty("eins").GetInt32());
        Assert.Equal(8, ant.GetProperty("verbunden").GetProperty("zwei").GetInt32());
        Assert.Contains(Zeilen(ant.GetProperty("folgen")).EnumerateArray(), g => Ist(g, "von", "E") && Ist(g, "nach", "G") && g.GetProperty("anzahl").GetInt32() == 8);

        var dok = wurzel.GetProperty("dokumente");
        Assert.Equal(30, dok.GetProperty("aktiv").GetInt32());
        var verbindung = Zeilen(dok.GetProperty("verbindung")).EnumerateArray().ToList();
        Assert.Contains(verbindung, g => Ist(g, "pnr", "plan") && Ist(g, "patient", true) && g.GetProperty("anzahl").GetInt32() == 8);
        Assert.Contains(verbindung, g => Ist(g, "pnr", "leer") && Ist(g, "inhalt", "antragsnummer") && Ist(g, "data", "xml") && g.GetProperty("anzahl").GetInt32() == 8);
        Assert.Contains(verbindung, g => Ist(g, "pnr", "antragsnummer") && Ist(g, "inhalt", "kein") && g.GetProperty("anzahl").GetInt32() == 8);
        Assert.Contains(verbindung, g => Ist(g, "pnr", "plannummer") && Ist(g, "patient", false) && g.GetProperty("anzahl").GetInt32() == 6);
        var zurAntwort = Zeilen(dok.GetProperty("antwortVerbindung")).EnumerateArray().ToList();
        Assert.Contains(zurAntwort, g => Ist(g, "pkAntwort", "passt") && g.GetProperty("anzahl").GetInt32() == 16);
        Assert.Contains(zurAntwort, g => Ist(g, "pkAntwort", "leer") && Ist(g, "type", "4") && g.GetProperty("anzahl").GetInt32() == 8);
        var pnr = dok.GetProperty("pnr");
        Assert.Contains(pnr.GetProperty("werte").EnumerateArray(), v => v.GetProperty("wert").GetString() == "form:A9999999+" && v.GetProperty("anzahl").GetInt32() == 8);
        var dokGegen = Zeilen(dok.GetProperty("gegenPlan")).EnumerateArray().ToList();
        Assert.Contains(dokGegen, g => Ist(g, "stand", "gesendet") && Ist(g, "antwortStatus", "G") && Ist(g, "zuschuss", true) && g.GetProperty("anzahl").GetInt32() == 8);
        Assert.Contains(dokGegen, g => Ist(g, "stand", "gesendet") && Ist(g, "antwortStatus", "kein") && Ist(g, "zuschuss", false) && Ist(g, "wna", "N") && g.GetProperty("anzahl").GetInt32() == 8);
        Assert.Equal(24, dok.GetProperty("jePlan").GetProperty("eins").GetInt32());

        // Je Plan: die letzte Antwort und das letzte Dokument gegen Zuschuss und Kennzeichen.
        var jePlan = Zeilen(wurzel.GetProperty("plaene").GetProperty("ehealth")).EnumerateArray().ToList();
        Assert.Equal(32, jePlan.Sum(g => g.GetProperty("anzahl").GetInt32()));
        Assert.Contains(jePlan, g => Ist(g, "zuschuss", true) && Ist(g, "wna", "N") && Ist(g, "antwortStatus", "G") && Ist(g, "dokument", "gesendet") && g.GetProperty("anzahl").GetInt32() == 8);
        Assert.Contains(jePlan, g => Ist(g, "zuschuss", false) && Ist(g, "wna", "J") && Ist(g, "antwortStatus", "A") && g.GetProperty("anzahl").GetInt32() == 8);
        Assert.Contains(jePlan, g => Ist(g, "zuschuss", false) && Ist(g, "wna", "N") && Ist(g, "antwortStatus", "kein") && Ist(g, "dokument", "gesendet") && Ist(g, "antragsnummer", true) && g.GetProperty("anzahl").GetInt32() == 8);
        Assert.Contains(jePlan, g => Ist(g, "antwortStatus", "kein") && Ist(g, "dokument", "kein") && Ist(g, "antragsnummer", false) && g.GetProperty("anzahl").GetInt32() == 8);
    }

    [Fact]
    public void Aenderungsantrag_und_mehrdeutige_Nummern_werden_nicht_geraten()
    {
        // Plan 1 trägt die Nummer, Plan 2 trägt sie als ursprüngliche: Die Antwort gehört zu Plan 1.
        // Die Nummer von Plan 3 und 4 ist doppelt vergeben: kein Plan. Die von Plan 5 steht nur als ursprüngliche da.
        Plaene(
            PlanZeile(1, antrag: "20261101", antragnr: Nummer(1)),
            PlanZeile(2, antrag: "20261101", antragnr: Nummer(2), uantrag: Nummer(1)),
            PlanZeile(3, antrag: "20261101", antragnr: Nummer(3)),
            PlanZeile(4, antrag: "20261101", antragnr: Nummer(3)),
            PlanZeile(5, antrag: "20261101", antragnr: "", uantrag: Nummer(5)),
            PlanZeile(6, antrag: "20261101", antragnr: "kurz"));
        var antworten = new List<string[]>();
        for (var i = 0; i < 6; i++) antworten.Add(AntwortZeile(10 + i, "G", data: Xml(1)));
        for (var i = 0; i < 6; i++) antworten.Add(AntwortZeile(20 + i, "G", data: Xml(3)));
        for (var i = 0; i < 6; i++) antworten.Add(AntwortZeile(30 + i, "G", data: Xml(5)));
        for (var i = 0; i < 6; i++) antworten.Add(AntwortZeile(40 + i, "G", data: "<Antwort>kurz</Antwort>"));
        TestDbf.Schreiben(Path.Combine(_daten, "EHEALTHANT.DBF"), AntwortMemo, [.. antworten]);

        using var doc = JsonDocument.Parse(Json());
        var gegen = Zeilen(doc.RootElement.GetProperty("antworten").GetProperty("gegenPlan")).EnumerateArray().ToList();
        foreach (var treffer in new[] { "antragsnummer", "mehrere", "ursprung", "kein" })
            Assert.Contains(gegen, g => Ist(g, "treffer", treffer) && g.GetProperty("anzahl").GetInt32() == 6);
        Assert.Equal(4, gegen.Count);
        KeineKleineZahl(doc.RootElement);
    }

    [Fact]
    public void Ohne_Memo_Datei_und_nach_Ablauf_der_Zeit_wird_nichts_geraten()
    {
        Plaene([.. Enumerable.Range(1, 6).Select(i => PlanZeile(i, antrag: "20261101", antragnr: Nummer(i)))]);
        TestDbf.Schreiben(Path.Combine(_daten, "EHEALTHANT.DBF"), AntwortMemo, [.. Enumerable.Range(1, 6).Select(i => AntwortZeile(i, "G", data: Xml(i)))]);

        using (var abgelaufen = JsonDocument.Parse(Json(memoZeit: TimeSpan.FromTicks(-1))))
        {
            var ant = abgelaufen.RootElement.GetProperty("antworten");
            Assert.False(ant.GetProperty("sucheVollstaendig").GetBoolean());
            var g = Assert.Single(Zeilen(ant.GetProperty("gegenPlan")).EnumerateArray());
            Assert.True(Ist(g, "treffer", "offen"));
            Assert.True(Ist(Assert.Single(Zeilen(ant.GetProperty("memo")).EnumerateArray()), "data", "offen"));
        }

        File.Delete(Path.Combine(_daten, "EHEALTHANT.FPT"));
        using var ohne = JsonDocument.Parse(Json());
        var memo = Assert.Single(Zeilen(ohne.RootElement.GetProperty("antworten").GetProperty("memo")).EnumerateArray());
        Assert.True(Ist(memo, "data", "ohneDatei"));
        Assert.True(Ist(Assert.Single(Zeilen(ohne.RootElement.GetProperty("antworten").GetProperty("gegenPlan")).EnumerateArray()), "treffer", "kein"));
    }

    [Fact]
    public void Nur_erlaubte_Praxen_werden_gezaehlt_und_fehlende_Tabellen_sind_kein_Fehler()
    {
        Plaene([.. Enumerable.Range(1, 6).Select(i => PlanZeile(i, antrag: "20261101"))]);
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX2", "HKPPLAN.DBF"), Plan, [.. Enumerable.Range(1, 9).Select(i => PlanZeile(i, antrag: "20261101"))]);
        TestDbf.Schreiben(Path.Combine(_daten, "GUIDDAT.DBF"), Dokument, [.. Enumerable.Range(1, 7).Select(i => DokumentZeile(i))]);

        using var alle = JsonDocument.Parse(Json());
        Assert.Equal(15, alle.RootElement.GetProperty("plaene").GetProperty("aktiv").GetInt32());
        Assert.Equal(7, alle.RootElement.GetProperty("dokumente").GetProperty("aktiv").GetInt32());
        using var eine = JsonDocument.Parse(Json([2]));
        Assert.Equal(9, eine.RootElement.GetProperty("plaene").GetProperty("aktiv").GetInt32());
        Assert.Equal(0, eine.RootElement.GetProperty("ehkp").GetProperty("aktiv").GetInt32());
        Assert.Equal(0, eine.RootElement.GetProperty("antworten").GetProperty("aktiv").GetInt32());
        // Die Dokumente gehören zu Praxis 1.
        Assert.Equal(0, eine.RootElement.GetProperty("dokumente").GetProperty("aktiv").GetInt32());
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
        var g = Assert.Single(Zeilen(plaene.GetProperty("gruppen")).EnumerateArray());
        Assert.True(g.GetProperty("abrechnung").GetBoolean());
        Assert.Equal("bis3Jahre", g.GetProperty("alter").GetString());
        var kopf = doc.RootElement.GetProperty("tabellen").EnumerateArray().First();
        // Gezählt werden die geltenden Sätze. Ein einzelner gelöschter steht nicht als Zahl da.
        Assert.Equal(6, kopf.GetProperty("saetze").GetInt32());
        Assert.Equal("wenige", kopf.GetProperty("geloescht").GetString());
    }
}
