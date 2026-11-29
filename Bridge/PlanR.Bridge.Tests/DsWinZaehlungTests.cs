using System.Text.Json;
using PlanR.Bridge.Dampsoft;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>
/// Die Zählabfrage gibt nur Anzahlen, feste Wörter und kurze Kennzeichen aus. Erfundene Daten; die Namen,
/// Nummern und Geburtsdaten hier sind Marken, die in keiner Antwort auftauchen dürfen.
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
        string status = "", string antragnr = "", string pat = "4711", string name = "Marknachname", string abrech = "") =>
        [pat.PadLeft(5), nr.ToString(), name, "Markvorname", "19630417", antrag, zuschuss, "", abrech, "", "20261003", wna, ehkp, status, "1", antragnr, "", "", ""];

    static readonly (string, char, int)[] Ehkp =
        [("HKPNR", 'N', 6), ("EHKP_ID", 'C', 100), ("STATUS", 'N', 2), ("PLAN_OK", 'C', 1), ("PA_OK", 'C', 1), ("DEL", 'C', 1)];

    static readonly (string, char, int)[] Verlauf =
        [("DATUM", 'D', 8), ("UHRZEIT", 'N', 4), ("HKPNR", 'N', 6), ("STATUS", 'N', 2), ("DEL", 'C', 1)];

    static readonly (string, char, int)[] Antwort =
    [
        ("GUID", 'C', 65), ("DATUM", 'D', 8), ("TYPE", 'N', 2), ("SUBTYPE", 'N', 2), ("PLANNR", 'C', 8),
        ("PRAXIS", 'C', 1), ("MAILBODY", 'C', 60), ("STATUS", 'C', 6), ("VERARB", 'C', 1),
    ];

    void Plaene(params string[][] zeilen) => TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN.DBF"), Plan, zeilen);

    string Json(HashSet<int>? praxen = null) => JsonSerializer.Serialize(DsWinZaehlung.Zaehlen(_daten, praxen, Enc, Heute));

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

    static JsonElement Zeilen(JsonElement gruppen) => gruppen.GetProperty("zeilen");

    [Fact]
    public void Namen_Nummern_und_Geburtsdaten_koennen_nicht_in_der_Antwort_stehen()
    {
        // Jede Spalte trägt eine Marke, auch die Kennzeichen-Spalten, in denen so etwas nie stehen sollte.
        var zeilen = new List<string[]>();
        for (var i = 0; i < 12; i++)
            zeilen.Add(PlanZeile(830000 + i, antrag: "20260913", zuschuss: i % 2 == 0 ? "20260921" : "", wna: i % 3 == 0 ? "J" : "N",
                status: "Mark" + i, antragnr: "Z77123456789012345", pat: (4700 + i).ToString(), name: "Marknachname" + i));
        Plaene([.. zeilen]);
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "HKPPLAN2.DBF"),
            [("HKPNR", 'N', 6), ("ANTRAGNR", 'C', 30), ("E_DATUM", 'D', 8), ("G_DATUM", 'D', 8)],
            [["830000", "Z77123456789012345", "20260913", "20260921"]]);
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "EHKP.DBF"), Ehkp,
            [.. Enumerable.Range(0, 12).Select(i => new[] { (830000 + i).ToString(), "Marknachname-4711-19630417", (i % 4).ToString(), "J", "N", "" })]);
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX1", "EHKPSTATUS.DBF"), Verlauf,
            [.. Enumerable.Range(0, 12).SelectMany(i => new[]
            {
                new[] { "20260913", "0915", (830000 + i).ToString(), "1", "" },
                new[] { "20260921", "1432", (830000 + i).ToString(), (i % 4).ToString(), "" },
            })]);
        TestDbf.Schreiben(Path.Combine(_daten, "EHEALTHANT.DBF"), Antwort,
            [.. Enumerable.Range(0, 12).Select(i => new[]
            {
                "guid-marknachname-4711", "20260921", "2", (i % 2).ToString(), (830000 + i).ToString(), "1",
                "Marknachname Markvorname 17.04.1963 Z77123456789012345", "Mark" + i, "J",
            })]);

        var json = Json();
        foreach (var marke in new[]
        {
            "Mark", "mark", "4711", "4700", "4701", "8300", "830", "Z77", "771234", "1963", "0417", "17.04",
            "2026", "0913", "0921", "1003", "09-13", "09-21", "0915", "1432", "guid", "Beispiel",
        })
            Assert.DoesNotContain(marke, json);

        using var doc = JsonDocument.Parse(json);
        var erlaubt = new HashSet<string>(StringComparer.Ordinal)
        {
            "leer", "kein", "fehlt", "breit", "unlesbar", "ohne", "bis3Monate", "bis1Jahr", "bis3Jahre", "aelter",
            "HKPPLAN", "HKPPLAN2", "EHKP", "EHKPSTATUS", "EHEALTHANT", "LETZTER",
            "abrechnung", "zuschuss", "antrag", "wna", "ehkp", "ehkpStatus", "antragsnummer", "ursprung", "eingliederung",
            "gutachter", "alter", "von", "nach", "letzterVerlauf", "type", "subtype", "status", "verarb",
        };
        var feldnamen = new HashSet<string>(StringComparer.Ordinal)
        {
            "STATUS", "WNA", "EHKP", "EXML", "SEND", "GA", "GUEB", "HKP24", "PLAN_OK", "PA_OK", "TYPE", "SUBTYPE", "VERARB",
            "ANTRAG", "ZUSCHUSS", "EINGLIED", "ABRECH", "GUTACHTER", "USCHRIFT", "LETZTEAEND", "ANTRAGNR", "UANTRAG",
            "MITNR", "UMITNR", "URHKPNR", "E_DATUM", "G_DATUM", "HKPNR", "EHKP_ID", "DATUM", "PLANNR", "PRAXIS",
        };
        foreach (var text in Texte(doc.RootElement))
        {
            var kurz = text.Length <= 2 && text.All(char.IsAsciiLetterOrDigit);
            var form = text.StartsWith("form:", StringComparison.Ordinal) && text.Length <= 14 && text[5..].All(c => c is '9' or 'A' or '?' or '+');
            Assert.True(kurz || form || erlaubt.Contains(text) || feldnamen.Contains(text), $"Unerwarteter Text in der Antwort: {text}");
        }
        // Schlüssel sind feste Wörter aus dem Programm, nie ein Feldinhalt.
        foreach (var name in Schluessel(doc.RootElement))
            Assert.True(name.All(char.IsAsciiLetter) || name == "plaene2", $"Unerwarteter Schlüssel: {name}");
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
    }

    [Fact]
    public void Kleine_Gruppen_werden_nicht_weiter_aufgeschluesselt()
    {
        // 7 gleiche offene Anträge, dazu 2 abgelehnte und 1 ersetzter Plan: Die drei Einzelnen dürfen nicht je für sich stehen.
        var zeilen = Enumerable.Range(1, 7).Select(i => PlanZeile(i, antrag: "20261101")).ToList();
        zeilen.Add(PlanZeile(8, antrag: "20261101", wna: "J"));
        zeilen.Add(PlanZeile(9, antrag: "20261101", wna: "J"));
        zeilen.Add(PlanZeile(10, antrag: "20250301", zuschuss: "20250310", wna: "J"));
        Plaene([.. zeilen]);

        using var doc = JsonDocument.Parse(Json());
        var plaene = doc.RootElement.GetProperty("plaene");
        Assert.Equal(10, plaene.GetProperty("aktiv").GetInt32());
        var gruppen = Zeilen(plaene.GetProperty("gruppen")).EnumerateArray().ToList();
        Assert.Equal(10, gruppen.Sum(g => g.GetProperty("anzahl").GetInt32()));
        var gross = gruppen.Single(g => g.GetProperty("anzahl").GetInt32() == 7);
        Assert.Equal("N", gross.GetProperty("wna").GetString());
        Assert.True(gross.GetProperty("antrag").GetBoolean());
        Assert.False(gross.GetProperty("zuschuss").GetBoolean());
        Assert.Equal("bis3Monate", gross.GetProperty("alter").GetString());
        var rest = gruppen.Single(g => g.GetProperty("anzahl").GetInt32() == 3);
        Assert.Equal(JsonValueKind.Null, rest.GetProperty("wna").ValueKind);
        Assert.Equal(JsonValueKind.Null, rest.GetProperty("zuschuss").ValueKind);

        var wna = plaene.GetProperty("werte").EnumerateArray().Single(v => v.GetProperty("feld").GetString() == "WNA");
        Assert.Equal(7, wna.GetProperty("werte")[0].GetProperty("anzahl").GetInt32());
        Assert.Equal("J", wna.GetProperty("selten")[0].GetString());
        Assert.Equal(3, wna.GetProperty("seltenAnzahl").GetInt32());
    }

    [Fact]
    public void Eine_einzelne_kleine_Gruppe_bleibt_ohne_Merkmale()
    {
        var rest = DsWinZaehlung.Gruppen(["a", "b"], [["x", "1"], ["y", "2"]]);
        var zeile = Assert.Single((List<object?>)rest["zeilen"]!);
        var o = (Dictionary<string, object?>)zeile!;
        Assert.Null(o["a"]);
        Assert.Null(o["b"]);
        Assert.Equal(2, o["anzahl"]);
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
    }

    [Fact]
    public void Nur_erlaubte_Praxen_werden_gezaehlt_und_fehlende_Tabellen_sind_kein_Fehler()
    {
        Plaene([.. Enumerable.Range(1, 6).Select(i => PlanZeile(i, antrag: "20261101"))]);
        TestDbf.Schreiben(Path.Combine(_daten, "PRAX2", "HKPPLAN.DBF"), Plan, [.. Enumerable.Range(1, 9).Select(i => PlanZeile(i, antrag: "20261101"))]);

        using var alle = JsonDocument.Parse(Json());
        Assert.Equal(15, alle.RootElement.GetProperty("plaene").GetProperty("aktiv").GetInt32());
        using var eine = JsonDocument.Parse(Json([2]));
        Assert.Equal(9, eine.RootElement.GetProperty("plaene").GetProperty("aktiv").GetInt32());
        Assert.Equal(0, eine.RootElement.GetProperty("ehkp").GetProperty("aktiv").GetInt32());
        Assert.Equal(0, eine.RootElement.GetProperty("antworten").GetProperty("aktiv").GetInt32());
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
        Assert.Equal(7, kopf.GetProperty("saetze").GetInt32());
        Assert.Equal(1, kopf.GetProperty("geloescht").GetInt32());
    }
}
