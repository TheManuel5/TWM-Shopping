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

export type Profile = { rut: string; canSell: boolean };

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