using PlanR.Bridge;
using Xunit;

namespace PlanR.Bridge.Tests;

/// <summary>Bestandsaufnahme der Bild-/Dokumentablage: nur Metadaten, keine Kennwörter.</summary>
public class AblageTests
{
    [Fact]
    public void ListetOrdnerTabellenUndAblageEintraegeOhneKennwoerter()
    {
        var w = Path.Combine(Path.GetTempPath(), "ablage-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path.Combine(w, "Images", "J2024"));
        File.WriteAllBytes(Path.Combine(w, "Images", "J2024", "A.STI"), new byte[10]);
        File.WriteAllBytes(Path.Combine(w, "bilder.dat"), new byte[10]);
        File.WriteAllText(Path.Combine(w, "prog.ini"), "[Bilder]\nIMAGEPATH1=D:\\Bilder\nPASSWORT=geheim\n[Sonst]\nFARBE=blau\n");
        try
        {
            var u = Ablage.Uebersicht(new[] { w });
            var wurzel = ((List<Dictionary<string, object?>>)u["wurzeln"]!)[0];
            var ini = (List<Dictionary<string, object?>>)wurzel["ini"]!;
            Assert.Contains(ini, e => (string?)e["schluessel"] == "IMAGEPATH1" && (string?)e["wert"] == @"D:\Bilder");
            Assert.DoesNotContain(ini, e => ((string?)e["schluessel"])!.Contains("PASS"));
            Assert.DoesNotContain(ini, e => (string?)e["schluessel"] == "FARBE");
            var tabellen = (List<Dictionary<string, object?>>)wurzel["tabellen"]!;
            Assert.Contains(tabellen, t => (string?)t["datei"] == "bilder.dat");
            var ordner = (List<Dictionary<string, object?>>)wurzel["ordner"]!;
            Assert.Contains(ordner, o => ((string?)o["ordner"])!.EndsWith("J2024"));
        }
        finally { Directory.Delete(w, true); }
    }
}
