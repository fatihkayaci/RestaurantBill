using System.Net;
using System.Net.Http.Headers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using RestaurantBill.Application.Common.Platform;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Entities.Platform;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Integration.Tests.Infrastructure;
using RestaurantBill.Persistence.Context;
using RestaurantBill.WebAPI.Extensions;
using RestaurantBill.WebAPI.Services;

namespace RestaurantBill.Integration.Tests.Features.Platform;

/// <summary>
/// Restoran token'ı platform uçlarında, platform token'ı restoran uçlarında geçmemeli. Gerçek kimlik kurulumu
/// (AddIdentityWithJwt + AddPlatformAuth) bir test sunucusunda çalıştırılır.
/// </summary>
public class PlatformSchemeSeparationTests : IAsyncLifetime
{
    private readonly string _dbName = Guid.NewGuid().ToString();
    private IHost _host = default!;
    private HttpClient _client = default!;

    private static readonly IConfiguration Config = new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["JwtSettings:SecretKey"] = "restaurant-test-secret-key-0123456789-abcdefghijklmnop",
            ["JwtSettings:Issuer"] = "RestaurantBillAPI",
            ["JwtSettings:Audience"] = "RestaurantBillClients",
            ["PlatformAuth:JwtSecret"] = "platform-test-secret-key-0123456789-ABCDEFGHIJKLMNOP",
            ["PlatformAuth:EncryptionKey"] = Convert.ToBase64String(new byte[32])
        })
        .Build();

    public async Task InitializeAsync()
    {
        _host = await new HostBuilder()
            .ConfigureWebHost(web => web
                .UseTestServer()
                .ConfigureServices(services =>
                {
                    services.AddSingleton(Config);
                    services.AddRouting();
                    services.AddAuthorization();
                    services.AddMemoryCache();
                    services.AddSingleton(TimeProvider.System);
                    services.AddScoped<ICurrentUserService>(_ => new FakeCurrentUserService());
                    services.AddDbContext<RestaurantBillDbContext>(o => o.UseInMemoryDatabase(_dbName));
                    services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<RestaurantBillDbContext>());
                    services.AddIdentityWithJwt(Config);
                    services.AddPlatformAuth(Config);
                })
                .Configure(app =>
                {
                    app.UseRouting();
                    app.UseAuthentication();
                    app.UseAuthorization();
                    app.UseEndpoints(endpoints =>
                    {
                        // Restoran uçları: [Authorize] (varsayılan şema). Platform uçları: PlatformControllerBase ile aynı öznitelik.
                        endpoints.MapGet("/restaurant", () => "ok").RequireAuthorization();
                        endpoints.MapGet("/platform", () => "ok")
                            .RequireAuthorization(new AuthorizeAttribute { AuthenticationSchemes = PlatformAuthOptions.Scheme });
                    });
                }))
            .StartAsync();
        _client = _host.GetTestClient();
    }

    public async Task DisposeAsync()
    {
        _client.Dispose();
        await _host.StopAsync();
        _host.Dispose();
    }

    private string RestaurantToken()
    {
        User user = User.Create("Sahip", "s@test.com", "5550000000");
        return new JwtTokenGenerator(Config).GenerateToken(user, Guid.NewGuid(), UserRole.Owner, "sahip", Guid.NewGuid());
    }

    private async Task<(string Token, Guid SessionId)> PlatformTokenAsync()
    {
        using IServiceScope scope = _host.Services.CreateScope();
        RestaurantBillDbContext db = scope.ServiceProvider.GetRequiredService<RestaurantBillDbContext>();
        PlatformAdmin admin = PlatformAdmin.Create("Yönetici", $"{Guid.NewGuid():N}@test.com");
        admin.SetPasswordHash("x");
        db.PlatformAdmins.Add(admin);
        PlatformAdminSession session = PlatformAdminSession.Create(admin.Id, Guid.NewGuid().ToString("N"), null, null, DateTime.UtcNow, DateTime.UtcNow.AddDays(1));
        db.PlatformAdminSessions.Add(session);
        await db.SaveChangesAsync();

        IPlatformTokenService tokens = scope.ServiceProvider.GetRequiredService<IPlatformTokenService>();
        return (tokens.CreateAccessToken(admin, session.Id).Token, session.Id);
    }

    private async Task<HttpStatusCode> GetAsync(string path, string? token)
    {
        using HttpRequestMessage request = new(HttpMethod.Get, path);
        if (token is not null)
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using HttpResponseMessage response = await _client.SendAsync(request);
        return response.StatusCode;
    }

    [Fact]
    public async Task RestaurantToken_WorksOnRestaurant_RejectedOnPlatform()
    {
        string token = RestaurantToken();
        Assert.Equal(HttpStatusCode.OK, await GetAsync("/restaurant", token));
        Assert.Equal(HttpStatusCode.Unauthorized, await GetAsync("/platform", token));
    }

    [Fact]
    public async Task PlatformToken_WorksOnPlatform_RejectedOnRestaurant()
    {
        (string token, _) = await PlatformTokenAsync();
        Assert.Equal(HttpStatusCode.OK, await GetAsync("/platform", token));
        Assert.Equal(HttpStatusCode.Unauthorized, await GetAsync("/restaurant", token));
    }

    [Fact]
    public async Task NoToken_RejectedOnBoth()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, await GetAsync("/platform", null));
        Assert.Equal(HttpStatusCode.Unauthorized, await GetAsync("/restaurant", null));
    }

    [Fact]
    public async Task RevokedSession_PlatformTokenRejectedImmediately()
    {
        (string token, Guid sessionId) = await PlatformTokenAsync();
        Assert.Equal(HttpStatusCode.OK, await GetAsync("/platform", token));

        using (IServiceScope scope = _host.Services.CreateScope())
        {
            RestaurantBillDbContext db = scope.ServiceProvider.GetRequiredService<RestaurantBillDbContext>();
            PlatformAdminSession session = await db.PlatformAdminSessions.SingleAsync(s => s.Id == sessionId);
            session.Revoke(DateTime.UtcNow);
            await db.SaveChangesAsync();
        }

        Assert.Equal(HttpStatusCode.Unauthorized, await GetAsync("/platform", token));
    }
}
