import { useEffect, useState } from 'react';
import { platformService } from '../api/platformService';
import { FilterSelect } from './PlatformUi';

// Müşteri filtresi için ad listesi: bir kez çekilir, oturum boyunca bellekte kalır.
let cache: Promise<{ id: string; name: string }[]> | null = null;
function loadCompanies() {
    if (!cache) {
        cache = platformService.getCompanies({ status: 'all', page: 1, pageSize: 500 })
            .then(r => r.items.map(c => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name, 'tr')))
            .catch(err => { cache = null; throw err; });
    }
    return cache;
}

export default function CompanyFilter({ value, onChange }: { value: string; onChange: (id: string) => void }) {
    const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
    useEffect(() => {
        let ignore = false;
        loadCompanies().then(list => { if (!ignore) setCompanies(list); }).catch(() => {});
        return () => { ignore = true; };
    }, []);

    const options = [{ value: '', label: 'Tüm müşteriler' }, ...companies.map(c => ({ value: c.id, label: c.name }))];
    // Listede olmayan (ör. bağlantıyla gelen) müşteri seçiliyse de görünsün.
    if (value && !companies.some(c => c.id === value)) options.push({ value, label: 'Seçili müşteri' });
    return <FilterSelect label="Müşteri" value={value} onChange={onChange} options={options} className="sm:max-w-64" />;
}
