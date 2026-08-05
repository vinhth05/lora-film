import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coffee,
  LoaderCircle,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  XCircle,
} from 'lucide-react';
import apiClient from '@/services/apiClient';

const money = value => `${Number(value || 0).toLocaleString('vi-VN')}đ`;

export default function EmployeePOSPage() {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [notice, setNotice] = useState(null);

  const loadProducts = useCallback(async () => {
    const response = await apiClient.get('/api/customer/concessions');
    setProducts(response.data?.data || []);
  }, []);

  const loadCart = useCallback(async () => {
    const response = await apiClient.get('/api/customer/cart');
    setCart(response.data?.data || null);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setNotice(null);
    try {
      await Promise.all([loadProducts(), loadCart()]);
    } catch (error) {
      setNotice({
        tone: 'error',
        message: error?.response?.data?.message || 'Không thể tải danh mục bắp nước tại quầy.',
      });
    } finally {
      setLoading(false);
    }
  }, [loadCart, loadProducts]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const filteredProducts = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('vi');
    if (!keyword) return products;
    return products.filter(product => product.name?.toLocaleLowerCase('vi').includes(keyword));
  }, [products, search]);

  const cartItem = productId => cart?.items?.find(item => item.productId === productId);
  const locked = cart?.status === 'CONFIRMED';
  const completed = locked && cart?.paymentStatus === 'SUCCESS';
  const cancelled = cart?.status === 'CANCELLED';

  const changeQuantity = async (product, change) => {
    if (updatingId || processing || locked || cancelled) return;
    const current = cartItem(product.id);
    const nextQuantity = Number(current?.quantity || 0) + change;
    setUpdatingId(product.id);
    setNotice(null);
    try {
      if (!current && nextQuantity > 0) {
        const response = await apiClient.post('/api/customer/cart/items', {
          productId: product.id,
          quantity: nextQuantity,
        });
        setCart(response.data?.data);
      } else if (current && nextQuantity > 0) {
        const response = await apiClient.put(`/api/customer/cart/items/${current.id}`, {
          quantity: nextQuantity,
        });
        setCart(response.data?.data);
      } else if (current) {
        await apiClient.delete(`/api/customer/cart/items/${current.id}`);
        await loadCart();
      }
    } catch (error) {
      setNotice({
        tone: 'error',
        message: error?.response?.data?.message || 'Không thể cập nhật số lượng sản phẩm.',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const removeItem = async itemId => {
    if (updatingId || processing || locked || cancelled) return;
    setUpdatingId(itemId);
    try {
      await apiClient.delete(`/api/customer/cart/items/${itemId}`);
      await loadCart();
    } catch (error) {
      setNotice({
        tone: 'error',
        message: error?.response?.data?.message || 'Không thể xóa sản phẩm khỏi đơn.',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const checkout = async () => {
    if (!cart?.items?.length || processing) return;
    setProcessing(true);
    setNotice(null);
    try {
      const response = await apiClient.post('/api/customer/cart/checkout');
      setCart(response.data?.data);
    } catch (error) {
      setNotice({
        tone: 'error',
        message: error?.response?.data?.message || 'Không thể chốt đơn bắp nước.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const completePayment = async success => {
    if (processing) return;
    setProcessing(true);
    setNotice(null);
    try {
      const response = await apiClient.post(`/api/customer/cart/mock-pay?success=${success}`);
      setCart(response.data?.data);
      setNotice({
        tone: success ? 'success' : 'error',
        message: success ? 'Đã ghi nhận thanh toán đơn bắp nước.' : 'Thanh toán chưa thành công.',
      });
    } catch (error) {
      setNotice({
        tone: 'error',
        message: error?.response?.data?.message || 'Không thể cập nhật kết quả thanh toán.',
      });
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-zinc-400">
        <LoaderCircle className="h-10 w-10 animate-spin text-amber-500" />
        <p className="text-sm font-bold">Đang mở quầy bắp nước…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1500px] flex-1 flex-col gap-6 pb-8 text-white">
      <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-5 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.22em] text-amber-500">POS bắp nước</p>
          <h1 className="mt-2 text-2xl font-black uppercase sm:text-3xl">Bán bắp nước tại quầy</h1>
          <p className="mt-2 text-sm text-zinc-400">Tạo đơn đồ ăn, thức uống độc lập với đơn vé xem phim.</p>
        </div>
        <div className="relative w-full md:w-80">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Tìm bắp, nước, combo…"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 py-3 pl-11 pr-4 text-sm outline-none focus:border-amber-500"
          />
        </div>
      </header>

      {notice && (
        <div role="alert" className={`flex items-center gap-3 rounded-2xl border p-4 text-sm font-bold ${
          notice.tone === 'success'
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            : 'border-red-500/30 bg-red-500/10 text-red-300'
        }`}>
          {notice.tone === 'success' ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
          {notice.message}
        </div>
      )}

      <div className="grid min-h-0 flex-1 gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <section className="min-w-0">
          {filteredProducts.length === 0 ? (
            <div className="flex min-h-80 flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-800 text-zinc-600">
              <Coffee className="mb-3 h-10 w-10" />
              <p className="text-sm font-bold">Không có sản phẩm phù hợp</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {filteredProducts.map(product => {
                const item = cartItem(product.id);
                const busy = updatingId === product.id;
                return (
                  <article key={product.id} className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 transition hover:border-amber-500/40">
                    <div className="aspect-[4/3] bg-zinc-950">
                      {product.imageUrl ? (
                        <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover"
                          onError={event => { event.currentTarget.style.display = 'none'; }} />
                      ) : (
                        <div className="flex h-full items-center justify-center"><Coffee className="h-10 w-10 text-zinc-700" /></div>
                      )}
                    </div>
                    <div className="p-4">
                      <h2 className="truncate text-sm font-black">{product.name}</h2>
                      <p className="mt-1 text-sm font-black text-amber-500">{money(product.price)}</p>
                      <div className="mt-4 flex h-10 items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-1">
                        <button type="button" aria-label={`Giảm ${product.name}`} disabled={!item || busy || locked || cancelled}
                          onClick={() => changeQuantity(product, -1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"><Minus size={14} /></button>
                        <span className="min-w-8 text-center text-sm font-black">{busy ? '…' : item?.quantity || 0}</span>
                        <button type="button" aria-label={`Thêm ${product.name}`} disabled={busy || locked || cancelled}
                          onClick={() => changeQuantity(product, 1)} className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-black hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-600"><Plus size={14} /></button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="flex h-fit max-h-[calc(100vh-7rem)] flex-col overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900 shadow-2xl xl:sticky xl:top-0">
          <div className="flex items-center gap-3 border-b border-zinc-800 p-5">
            <ShoppingCart className="h-5 w-5 text-amber-500" />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-black uppercase">Đơn bắp nước</h2>
              {cart?.publicId && <p className="mt-1 truncate font-mono text-[9px] text-zinc-600">#{cart.publicId}</p>}
            </div>
            {cart?.status && <span className="rounded-full bg-zinc-800 px-2.5 py-1 text-[9px] font-black text-zinc-400">{completed ? 'COMPLETED' : cart.status}</span>}
          </div>

          <div className="min-h-40 flex-1 overflow-y-auto p-3">
            {!cart?.items?.length ? (
              <div className="flex min-h-48 flex-col items-center justify-center text-zinc-600"><ShoppingCart className="mb-3 h-9 w-9" /><p className="text-xs font-bold">Đơn đang trống</p></div>
            ) : (
              <div className="space-y-2">
                {cart.items.map(item => (
                  <div key={item.id} className="flex items-center gap-3 rounded-2xl bg-zinc-950 p-3">
                    <div className="min-w-0 flex-1"><p className="truncate text-xs font-black">{item.productName}</p><p className="mt-1 text-[10px] text-zinc-500">{money(item.unitPrice)} × {item.quantity}</p></div>
                    <strong className="text-xs">{money(item.finalAmount)}</strong>
                    {!locked && !cancelled && <button type="button" aria-label={`Xóa ${item.productName}`} disabled={updatingId === item.id} onClick={() => removeItem(item.id)} className="text-zinc-600 hover:text-red-400"><Trash2 size={15} /></button>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-4 border-t border-zinc-800 bg-zinc-950 p-5">
            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-zinc-500"><span>Số lượng</span><strong className="text-white">{cart?.totalQuantity || 0}</strong></div>
              <div className="flex items-end justify-between border-t border-zinc-800 pt-3"><span className="font-black uppercase tracking-wider text-zinc-500">Khách cần trả</span><strong className="text-2xl text-amber-500">{money(cart?.finalAmount)}</strong></div>
            </div>

            {completed || cancelled ? (
              <button type="button" onClick={loadCart} className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-black text-black"><Plus size={17} /> Tạo đơn mới</button>
            ) : locked ? (
              <div className="space-y-2">
                <p className="rounded-xl bg-blue-500/10 p-3 text-center text-xs font-black text-blue-300">Đơn đã chốt · chọn kết quả thanh toán</p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={processing} onClick={() => completePayment(true)} className="rounded-xl bg-emerald-500 py-3 text-xs font-black text-black disabled:opacity-50">Thành công</button>
                  <button type="button" disabled={processing} onClick={() => completePayment(false)} className="rounded-xl border border-red-500/40 py-3 text-xs font-black text-red-400 disabled:opacity-50">Thất bại</button>
                </div>
              </div>
            ) : (
              <button type="button" disabled={!cart?.items?.length || processing} onClick={checkout}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3.5 text-sm font-black text-black hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-600">
                {processing && <LoaderCircle className="h-4 w-4 animate-spin" />} Chốt đơn bắp nước
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
