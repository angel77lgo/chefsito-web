export type FreshnessTone = 'fresh' | 'warn' | 'critical';

export interface FreshnessInfo {
	label: string;
	hoursLeft: number;
	percent: number;
	tone: FreshnessTone;
	isUrgent: boolean;
}

export function getCategoryIcon(category: string, itemName = ''): string {
	const cat = category.trim().toUpperCase();
	const name = itemName.trim().toLowerCase();

	if (name.includes('huevo') || name.includes('egg')) return 'egg';
	if (cat === 'PRODUCE') return 'eco';
	if (cat === 'DAIRY') return 'water_drop';
	if (cat === 'MEAT') return 'kebab_dining';
	if (cat === 'PANTRY') return 'kitchen';
	return 'inventory_2';
}

export function getFreshnessInfo(expiresAt: string): FreshnessInfo {
	const target = new Date(expiresAt).getTime();
	if (Number.isNaN(target)) {
		return { label: 'Sin fecha', hoursLeft: 168, percent: 75, tone: 'fresh', isUrgent: false };
	}

	const diffMs = target - Date.now();
	const hoursLeft = Math.round(diffMs / (1000 * 60 * 60));

	if (hoursLeft <= 0) {
		return { label: 'Caducado', hoursLeft: 0, percent: 8, tone: 'critical', isUrgent: true };
	}
	if (hoursLeft < 72) {
		const days = Math.max(1, Math.ceil(hoursLeft / 24));
		return {
			label: hoursLeft < 24 ? `${hoursLeft}h restantes` : `${days}d restantes`,
			hoursLeft,
			percent: Math.max(15, Math.min(45, Math.round((hoursLeft / 72) * 45))),
			tone: 'critical',
			isUrgent: true
		};
	}
	if (hoursLeft <= 144) {
		const days = Math.ceil(hoursLeft / 24);
		return {
			label: `${days}d restantes`,
			hoursLeft,
			percent: 68,
			tone: 'warn',
			isUrgent: false
		};
	}

	const days = Math.ceil(hoursLeft / 24);
	return {
		label: `${days}d restantes`,
		hoursLeft,
		percent: 94,
		tone: 'fresh',
		isUrgent: false
	};
}

export function getQuantityPercent(quantity: number, lowStockThreshold: number): number {
	const safeQty = Math.max(0, quantity);
	const cap = Math.max(lowStockThreshold * 3, 5);
	return Math.max(8, Math.min(100, Math.round((safeQty / cap) * 100)));
}
