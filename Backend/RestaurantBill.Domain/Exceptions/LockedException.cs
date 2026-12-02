namespace RestaurantBill.Domain.Exceptions
{
    /// <summary>423: hesap geçici olarak kilitli (art arda hatalı giriş denemesi).</summary>
    public class LockedException : BaseException
    {
        public LockedException(string message) : base(message, 423) { }
    }
}
