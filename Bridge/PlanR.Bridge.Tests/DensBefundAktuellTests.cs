using PlanR.Bridge.Dens;
using Xunit;

namespace PlanR.Bridge.Tests;

public class DensBefundAktuellTests
{
    [Fact]
    public void Art1_mit_Zaehnen_bleibt_der_01()
    {
        var gewaehlt = DensBefund.Aktueller(new List<object?> { Kopf(1, "2026-11-20", "09:00", 2, (16, (ushort)0x1000)), Kopf(0, "2026-11-26", "12:00", 5, (11, (ushort)2)) });
        Assert.Equal(2, Convert.ToInt32(gewaehlt!["number"]));
    }

    [Fact]
    public void Ohne_Art1_zaehlt_der_Zahnstatus_aus_DENS()
    {
        var gewaehlt = DensBefund.Aktueller(new List<object?> { Kopf(0, "2026-11-26", "08:15", 4, (15, (ushort)0x1000), (21, (ushort)4)) });
        Assert.Equal(4, Convert.ToInt32(gewaehlt!["number"]));
        Assert.Equal(0, Convert.ToInt32(gewaehlt["kind"]));
    }

    [Fact]
    public void Planbefund_nur_mit_Luecken_verdeckt_den_01_nicht()
    {
        var luecken = Kopf(3, "2026-11-26", "15:00", 9, (15, (ushort)4), (21, (ushort)4));
        var status = Kopf(0, "2026-11-20", "08:00", 3, (16, (ushort)0x1002));
        var gewaehlt = DensBefund.Aktueller(new List<object?> { luecken, status });
        Assert.Equal(3, Convert.ToInt32(gewaehlt!["number"]));
    }

    [Fact]
    public void Ohne_Zahnzeilen_bleibt_der_Befund_leer()
    {
        Assert.Null(DensBefund.Aktueller(new List<object?> { Kopf(1, "2026-11-26", "10:00", 1) }));
    }

    static Dictionary<string, object?> Kopf(int kind, string date, string time, int number, params (int Zahn, ushort Status)[] zaehne)
    {
        var teeth = new List<object?>();
        foreach (var (zahn, status) in zaehne)
        {
            var raw = new byte[92];
            BitConverter.GetBytes((short)zahn).CopyTo(raw, 0);
            BitConverter.GetBytes(status).CopyTo(raw, 4);
            teeth.Add(new Dictionary<string, object?> { ["number"] = zahn, ["data"] = Convert.ToBase64String(raw) });
        }
        return new Dictionary<string, object?>
        {
            ["kind"] = kind, ["date"] = date, ["time"] = time, ["number"] = number, ["teeth"] = teeth,
        };
    }
}
