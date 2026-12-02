using RestaurantBill.Domain.Entities.Platform;

namespace RestaurantBill.Application.Common.Platform;

/// <summary>Platform şeması ("Platform") için kısa ömürlü access token üretir.</summary>
public interface IPlatformTokenService
{
    (string Token, DateTime ExpiresAt) CreateAccessToken(PlatformAdmin admin, Guid sessionId);
}
