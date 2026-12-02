using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Domain.Entities
{
    public class Membership : BaseEntity
    {
        public Guid BranchId { get; private set; }
        public Branch Branch { get; private set; } = default!;
        public MembershipPlanType PlanType { get; private set; }
        public MembershipStatus Status { get; private set; } = MembershipStatus.Active;
        public DateTime StartDate { get; private set; }
        public DateTime EndDate { get; private set; }

        protected Membership() { }

        public static Membership Create(Guid branchId, MembershipPlanType planType, DateTime startDate, DateTime endDate)
        {
            if (branchId == Guid.Empty)
                throw new DomainException("Geçersiz şube.");

            if (endDate <= startDate)
                throw new DomainException("Bitiş tarihi başlangıç tarihinden sonra olmalı.");

            return new Membership
            {
                BranchId = branchId,
                PlanType = planType,
                StartDate = startDate,
                EndDate = endDate,
                Status = MembershipStatus.Active
            };
        }

        public void Cancel()
        {
            if (Status == MembershipStatus.Cancelled)
                throw new DomainException("Üyelik zaten iptal edilmiş.");

            Status = MembershipStatus.Cancelled;
        }

        /// <summary>
        /// Bitiş tarihini ileri alır (platform paneli). Yeni bitiş mevcut bitişten sonra olmalı; iptal edilmiş üyelik
        /// uzatılamaz. Süresi dolmuş (Expired) üyelik yeniden Active olur.
        /// </summary>
        public void Extend(DateTime newEndDate)
        {
            if (Status == MembershipStatus.Cancelled)
                throw new DomainException("İptal edilmiş üyelik uzatılamaz.");

            if (newEndDate <= EndDate)
                throw new DomainException("Yeni bitiş tarihi mevcut bitiş tarihinden sonra olmalı.");

            EndDate = newEndDate;
            if (Status == MembershipStatus.Expired)
                Status = MembershipStatus.Active;
        }

        public void Expire()
        {
            Status = MembershipStatus.Expired;
        }

        public bool IsCurrentlyActive()
        {
            return Status == MembershipStatus.Active && DateTime.UtcNow <= EndDate;
        }
    }
}
