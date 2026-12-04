using PlanR.Bridge.Z1;
using Xunit;

namespace PlanR.Bridge.Tests;

using Zeile = Dictionary<string, object?>;

/// <summary>Karteikarte aus Z1 (BEH, FREITEXT), nur lesend. Erfundene Daten im Aufbau der Z1-Demo.</summary>
public sealed class Z1KarteiTests
{
    static Zeile Beh(string datum, int lfd, string textart = "", string text = "", string nr = "", string goart = "", string anzahl = "100", string zaehne = "") => new()
    {
        ["datum"] = datum, ["lfd"] = lfd.ToString(), ["textart"] = textart, ["text"] = text,
        ["nr"] = nr, ["goart"] = goart, ["anzahl"] = anzahl, ["zaehne"] = zaehne,
    };

    static readonly Dictionary<(string, string), string> Katalog = new()
    {
        [("g", "01")] = "eingehende Untersuchung",
        [("g", "31")] = "Trepanation eines pulpatoten Zahnes",
        [("q", "1040")] = "Professionelle Zahnreinigung",
        [("g", "ä925a")] = "Röntgendiagnostik der Zähne",
    };

    static List<Zeile> Eintraege(Zeile antwort) => (List<Zeile>)antwort["entries"]!;

    [Fact]
    public void Leistungen_nur_bema_und_goz_aus_dem_katalog_neueste_zuerst()
    {
        var beh = new List<Zeile>
        {
            Beh("20190901", 50, nr: "01", goart: "g"),
            Beh("20190901", 250, nr: "1040", goart: "q", anzahl: "2700", zaehne: "7BFE7FFE0000000000"),
            Beh("20190901", 400, nr: "RISK", goart: "q"),          // nicht im Katalog: fällt weg
            Beh("20190916", 100, "d", "Schmerzen 24", "ä925a", "g", zaehne: "001000000000000000"),
            Beh("20190916", 300, nr: "31", goart: "g", zaehne: "001000000000000000"),
            Beh("20190916", 150, "k", "Endo erforderlich"),         // Karteitext, keine Leistung
            Beh("20190916", 500, nr: "1040", goart: "7"),           // Material: keine BEMA/GOZ-Leistung
        };
        var e = Eintraege(Z1Kartei.Leistungen(beh, Katalog));
        Assert.Equal(["31", "ä925a", "1040", "01"], e.Select(x => (string)x["nr"]!).ToArray());
        Assert.Equal("2019-09-16", e[0]["date"]);
        Assert.Equal("bema", e[0]["kind"]);
        Assert.Equal("24", e[0]["zahn"]);
        Assert.Equal("Trepanation eines pulpatoten Zahnes", e[0]["text"]);
        var pzr = e[2];
        Assert.Equal("goz", pzr["kind"]);
        Assert.Equal(27, pzr["anzahl"]);
        Assert.Equal("", pzr["zahn"]);
        Assert.Equal(1, e[3]["anzahl"]);
    }

    [Fact]
    public void Notizen_fassen_zeilen_eines_tages_zusammen_und_holen_den_freitext()
    {
        var beh = new List<Zeile>
        {
            Beh("20190901", 150, "k", "Zahnstein bei nächster 01"),
            Beh("20190901", 200, "k", "für Zahn 15 Privatplan erstellt"),
            Beh("20190901", 250, nr: "1040", goart: "q"),
            Beh("20190901", 350, "k", "Pat. war mit PZR sehr zufrieden...-->[  1] "),
            Beh("20261110", 552, "k", "PlanR Diktat. Der Text steht in der Karteikarte, ob diktiert"),
            Beh("20261110", 553, "k", "oder getippt."),
            Beh("20261114", 555, "k", "Kontrolle in drei Monaten"),
            Beh("20261114", 556, "d", "Schmerzen 24", "ä925a", "g"),
        };
        var freitext = new Dictionary<string, string> { ["1"] = "Pat. war mit PZR sehr zufrieden\r\nwünscht sich Recall für PZR" };
        var e = Eintraege(Z1Kartei.Notizen(beh, freitext));
        Assert.Equal(
            [
                "Kontrolle in drei Monaten",
                "PlanR Diktat. Der Text steht in der Karteikarte, ob diktiert oder getippt.",
                "Pat. war mit PZR sehr zufrieden wünscht sich Recall für PZR",
                "Zahnstein bei nächster 01 für Zahn 15 Privatplan erstellt",
            ],
            e.Select(x => (string)x["text"]!).ToArray());
        Assert.Equal("2026-11-14", e[0]["date"]);
        Assert.Equal("", e[0]["time"]);
    }

    [Fact]
    public void Notiz_ohne_freitext_behaelt_den_anfang_ohne_verweis()
    {
        var e = Eintraege(Z1Kartei.Notizen([Beh("20190817", 200, "k", "Nächster Termin: Füllungstherapie. (KV über M...-->[  1]")], new Dictionary<string, string>()));
        Assert.Equal("Nächster Termin: Füllungstherapie. (KV über M", e.Single()["text"]);
    }

    [Theory]
    [InlineData("4", "", "", "", "abgerechnet")]
    [InlineData("1", "20260101", "20260301", "20260401", "abgerechnet")]
    [InlineData("1", "20260101", "20260301", "", "eingegliedert")]
    [InlineData("1", "20260101", "", "", "genehmigt")]
    [InlineData("", "", "", "", "geplant")]
    public void Planstand_aus_den_daten(string status, string genehmigt, string ende, string abgerechnet, string stand) =>
        Assert.Equal(stand, Z1Kartei.PlanStand(status, genehmigt, ende, abgerechnet));

    [Fact]
    public void Archiv_nur_liste_neueste_zuerst_nicht_holbar()
    {
        var archiv = new List<Zeile>
        {
            new() { ["lfd"] = "   1", ["datum"] = "20240105", ["titel"] = "OPG  ", ["typ"] = "JPG" },
            new() { ["lfd"] = "2", ["datum"] = "20250301", ["titel"] = "", ["typ"] = "" },
            new() { ["lfd"] = "", ["datum"] = "20250302", ["titel"] = "ohne Nummer", ["typ"] = "" },
        };
        var e = (List<object?>)Z1Kartei.Archiv(archiv)["items"]!;
        Assert.Equal(2, e.Count);
        var a = (Zeile)e[0]!; var b = (Zeile)e[1]!;
        Assert.Equal(("2", "2025-03-01", "Archiveintrag", false), ((string)a["nr"]!, (string)a["date"]!, (string)a["titel"]!, (bool)a["holbar"]!));
        Assert.Equal(("1", "OPG", "jpg", "archiv"), ((string)b["nr"]!, (string)b["titel"]!, (string)b["typ"]!, (string)b["art"]!));
    }
}
