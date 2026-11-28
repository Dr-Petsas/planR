using PlanR.Bridge.Dens;
using Xunit;

namespace PlanR.Bridge.Tests;

public class DensKassenAmpelTests
{
    static byte[] Plan() => new byte[674];

    static void Datum(byte[] plan, int offset, int jahr, int monat, int tag)
    {
        plan[offset] = (byte)tag;
        plan[offset + 1] = (byte)monat;
        BitConverter.GetBytes((ushort)jahr).CopyTo(plan, offset + 2);
    }

    static void Antrag(byte[] plan, string nummer)
    {
        for (var i = 0; i < nummer.Length && i < 32; i++) plan[554 + i] = (byte)nummer[i];
    }

    [Fact]
    public void Bewilligung_ist_gruen()
    {
        var plan = Plan();
        Datum(plan, 156, 2026, 3, 1);
        var stand = DensHkp.Kassenstand(plan);
        Assert.NotNull(stand);
        Assert.Equal("", stand.Value.Antrag);
        Assert.Equal("2026-03-01", stand.Value.Genehmigt);
    }

    [Fact]
    public void Antragsnummer_ohne_Bewilligung_ist_gelb()
    {
        var plan = Plan();
        BitConverter.GetBytes((short)2).CopyTo(plan, 62);
        Datum(plan, 52, 2026, 4, 2);
        Antrag(plan, "EEBZ0-1");
        var stand = DensHkp.Kassenstand(plan);
        Assert.NotNull(stand);
        Assert.Equal("2026-04-02", stand.Value.Antrag);
        Assert.Equal("", stand.Value.Genehmigt);
    }

    [Fact]
    public void Ohne_Antrag_und_ohne_Bewilligung_bleibt_draussen()
    {
        var plan = Plan();
        BitConverter.GetBytes((short)2).CopyTo(plan, 62);
        Datum(plan, 52, 2026, 4, 2);
        Assert.Null(DensHkp.Kassenstand(plan));
    }

    [Fact]
    public void Privatplan_mit_Antragsnummer_bleibt_draussen()
    {
        var plan = Plan();
        Datum(plan, 52, 2026, 4, 2);
        Antrag(plan, "EEBZ0-1");
        Assert.Null(DensHkp.Kassenstand(plan));
    }

    [Fact]
    public void Kassenentscheid_ohne_Bewilligung_wird_nicht_gelb()
    {
        var plan = Plan();
        BitConverter.GetBytes((short)2).CopyTo(plan, 62);
        Datum(plan, 52, 2026, 4, 2);
        Datum(plan, 620, 2026, 4, 8);
        Antrag(plan, "EEBZ0-1");
        Assert.Null(DensHkp.Kassenstand(plan));
    }

    [Fact]
    public void Abgerechnete_Bewilligung_bleibt_draussen()
    {
        var plan = Plan();
        Datum(plan, 156, 2026, 3, 1);
        Datum(plan, 172, 2026, 6, 1);
        Assert.Null(DensHkp.Kassenstand(plan));
    }
}
