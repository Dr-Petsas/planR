using PlanR.Bridge.Dens;
using Xunit;

namespace PlanR.Bridge.Tests;

public class DensGozSchreibweiseTests
{
    [Fact]
    public void Vorhandene_Ziffer_behaelt_die_Schreibweise_des_Katalogs()
    {
        Assert.Equal("5070A", DensKvaPze.WieImKatalog("5070a", ["5070", "5070A"]));
        Assert.Equal("2197a", DensKvaPze.WieImKatalog("2197A", ["2197a"]));
    }

    [Fact]
    public void Fehlende_Analogziffer_wird_mit_grossem_A_geschrieben()
    {
        Assert.Equal("2220A", DensKvaPze.WieImKatalog("2220a", ["2220"]));
    }
}
