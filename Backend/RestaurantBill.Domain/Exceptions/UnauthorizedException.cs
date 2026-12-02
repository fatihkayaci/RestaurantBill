namespace RestaurantBill.Domain.Exceptions
{
    /// <summary>401: kimlik doğrulanamadı (ör. platform girişinde hatalı e-posta/şifre, geçersiz oturum).</summary>
    public class UnauthorizedException : BaseException
    {
        public UnauthorizedException(string message) : base(message, 401) { }
    }
}
