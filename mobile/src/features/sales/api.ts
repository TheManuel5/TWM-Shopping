import { apiRequest } from '@/services/api';

type Resource = 'conversaciones' | 'mensajes' | 'pedidos' | 'tarifas';

type Result<T> = {
    revision: number;
    items: T[];
};

export function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    return apiRequest<T>(path, options);
}

export function list<T>(resource: Resource) {
    return request<Result<T>>(`/${resource}`);
}

export function save(
    resource: Resource,
    revision: number,
    body: object,
    id?: string,
) {
    const path = `/${resource}${id === undefined ? '' : `/${encodeURIComponent(id)}`}`;
    return request<unknown>(path, {
        method: id === undefined ? 'POST' : 'PUT',
        headers: {
            'Content-Type': 'application/json',
            'If-Match': String(revision),
        },
        body: JSON.stringify(body),
    });
}

export function deleteRate(id: string | number, revision: number) {
    return request<unknown>(`/tarifas/${encodeURIComponent(String(id))}`, {
        method: 'DELETE',
        headers: {
            'If-Match': String(revision),
        },
    });
}

export type Profile = { rut: string; canSell: boolean; canAdmin?: boolean };

export type Thread = {
    id: string;
    name: string;
    customerName: string;
    customerRut: string;
    sellerRut: string;
    productId: string;
    lastMsg: string;
    unread: number;
};

export async function openProductThread(
    product: { id: string; ownerRut: string },
    customerRut: string,
) {
    if (product.ownerRut === customerRut) {
        throw new Error('Esta publicación pertenece a tu cuenta.');
    }
    const [type, number] = product.id.split('-');
    if (!/^[PS]$/.test(type) || !/^\d+$/.test(number ?? '')) {
        throw new Error('Esta publicación no admite conversaciones.');
    }
    const id = `${type}:${number}:${customerRut}:${product.ownerRut}`;
    const current = await list<Thread>('conversaciones');
    const existing = current.items.find((thread) =>
        thread.id === id ||
        (thread.productId === product.id && thread.customerRut === customerRut &&
            thread.sellerRut === product.ownerRut)
    );
    if (existing) return existing.id;
    try {
        await save('conversaciones', current.revision, { id, productId: product.id });
    } catch (cause) {
        const updated = await list<Thread>('conversaciones').catch(() => null);
        if (!updated?.items.some((thread) => thread.id === id)) throw cause;
    }
    return id;
}

export type Order = {
    id: string;
    customerRut: string;
    sellerRut: string;
    customer: string;
    date: string;
    status: string;
    total: number;
    dispatch: { carrier: string; tracking: string; status: string } | null;
};
