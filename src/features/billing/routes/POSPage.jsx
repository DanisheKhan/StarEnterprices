import { useState, useMemo, useRef, useEffect, useDeferredValue } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import {
  Button,
  Input,
  CurrencyInput,
  Badge,
  Card,
  Modal,
} from '@/shared/ui';
import { useProducts, useProductUnits, findStoreUnitBySerial } from '@/features/inventory';
import { usePlaceSale, useInvoiceDetail, useCustomerLookup } from '../hooks/useBilling';
import { InvoicePrintModal } from '../components/InvoicePrintModal';
import ResponsiveSlideCommit from '@/components/ui/ResponsiveSlideCommit';
import HoldButton from '@/components/ui/HoldButton';
import RubberSegment from '@/components/ui/RubberSegment';
import { useToast } from '@/components/ui/ToastProvider';
import { formatCurrency, formatIndianNumber, toTitleCase } from '@/shared/lib/format';
import { isValidIndianPhone, isValidGstin, cleanPhone } from '@/shared/lib/validation';
import { getErrorMessage } from '@/shared/lib/errors';
import { cn } from '@/shared/lib/cn';
import {
  Barcode,
  Plus,
  Trash2,
  Check,
  AlertCircle,
  Banknote,
  QrCode,
  CreditCard,
  RotateCcw,
  User,
  Building,
  Package,
  ArrowRight,
  ArrowLeft,
  ShoppingBag,
  Tag,
  Coins,
  Receipt,
  FileCheck2,
  Search,
  X,
  ArrowUp,
} from 'lucide-react';

const STEPS = [
  { id: 1, label: 'Cart Items', icon: ShoppingBag },
  { id: 2, label: 'Customer Details', icon: User },
  { id: 3, label: 'Payment & Settlement', icon: Banknote },
];

function ProductThumbnail({ imageUrl, sku, name }) {
  const [error, setError] = useState(false);

  if (imageUrl && !error) {
    return (
      <img
        src={imageUrl}
        alt={name}
        loading="lazy"
        className="w-full h-full object-cover block group-hover:opacity-95 transition-opacity duration-200"
        onError={() => setError(true)}
      />
    );
  }

  return (
    <div className="flex flex-col items-center justify-center text-muted">
      <Package size={22} />
      <span className="text-[9px] font-mono leading-none mt-1">
        {sku?.slice(-4) || 'ITEM'}
      </span>
    </div>
  );
}

export function POSPage() {
  const { store } = useOutletContext();
  const navigate = useNavigate();
  const searchInputRef = useRef(null);

  // Stepper state (1: Cart Items, 2: Customer, 3: Payment & Settlement)
  const [currentStep, setCurrentStep] = useState(1);

  // Bill Items Cart State
  const [cart, setCart] = useState([]);

  // Bill-Level Discount State
  const [billDiscountType, setBillDiscountType] = useState('flat'); // 'flat' (₹) | 'percent' (%)
  const [billDiscountValue, setBillDiscountValue] = useState('');

  // Customer State (Step 2)
  const [customerType, setCustomerType] = useState('walkin'); // 'walkin' | 'registered'
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [customerCity, setCustomerCity] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');

  // Payment Tender State (Step 3)
  const [settlementType, setSettlementType] = useState('full'); // 'full' | 'partial' | 'pending'
  const [partialCollectedAmount, setPartialCollectedAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('cash'); // 'cash' | 'upi' | 'card' | 'emi'
  const [cashTendered, setCashTendered] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Barcode / Catalog Search & Filter State
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Receipt Modal State
  const [completedInvoiceId, setCompletedInvoiceId] = useState(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetTapHint, setResetTapHint] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [highlightBillItems, setHighlightBillItems] = useState(false);
  const pendingRedirectRef = useRef(null);
  const redirectTimerRef = useRef(0);
  const scrollTimerRef = useRef(0);
  const billItemsRef = useRef(null);
  const searchContainerRef = useRef(null);

  useEffect(() => {
    return () => {
      clearTimeout(redirectTimerRef.current);
      clearTimeout(scrollTimerRef.current);
    };
  }, []);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setIsSearchFocused(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function scrollToBillItems() {
    clearTimeout(scrollTimerRef.current);
    setHighlightBillItems(true);
    setIsSearchFocused(false);
    requestAnimationFrame(() => {
      setTimeout(() => {
        billItemsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    });
    scrollTimerRef.current = setTimeout(() => {
      setHighlightBillItems(false);
    }, 1400);
  }

  function scrollToSearch() {
    searchContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    }, 250);
  }

  // Serial Unit Selector Modal State
  const [isUnitSelectorOpen, setIsUnitSelectorOpen] = useState(false);
  const [pendingProduct, setPendingProduct] = useState(null);
  const [unitModalSearch, setUnitModalSearch] = useState('');

  // Repeat Customer Lookup by Phone
  const { data: customerMatches = [] } = useCustomerLookup(customerPhone);

  // Data Queries
  const { data: products = [] } = useProducts(store?.id);

  // Pre-load all store serialized units upfront with 0ms persistent cache
  // This guarantees lightning-fast, instantaneous serial number modal display
  const { data: allStoreUnits = [], isLoading: storeUnitsLoading } = useProductUnits(
    store?.id,
    null,
    null,
    {
      enabled: Boolean(store?.id),
    }
  );

  // Unused serials stay bound to the selected product. Used serials are a store-wide
  // cash-bill pool and can be attached to any product on the bill.
  const unusedUnits = useMemo(() => {
    if (!pendingProduct) return [];
    return allStoreUnits.filter(
      (u) => u.product_id === pendingProduct.id && u.status === 'in_stock'
    );
  }, [allStoreUnits, pendingProduct]);

  const usedUnits = useMemo(() => {
    return allStoreUnits
      .filter((u) => u.status === 'sold')
      .map((u) => ({
        ...u,
        origin_product_name: products.find((p) => p.id === u.product_id)?.name || null,
      }));
  }, [allStoreUnits, products]);

  const unitsLoading = storeUnitsLoading && unusedUnits.length === 0 && usedUnits.length === 0;
  const hasUsedSerial = cart.some((item) => item.is_used_serial);
  const { data: invoiceDetail } = useInvoiceDetail(completedInvoiceId);
  const placeSaleMutation = usePlaceSale();
  const toast = useToast();

  // Keyboard shortcut: Press F2 or / to focus search
  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.key === 'F2' || e.key === '/') && document.activeElement !== searchInputRef.current) {
        e.preventDefault();
        if (currentStep === 1) {
          searchInputRef.current?.focus();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentStep]);

  // Extract categories for filter tabs
  const categories = useMemo(() => {
    const map = new Map();
    products.forEach((p) => {
      if (p.categories?.name) {
        const catId = p.categories.id || p.categories.name;
        const existing = map.get(catId);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(catId, { id: catId, name: p.categories.name, count: 1 });
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [products]);

  // Matching items to display in the Available Items section & search
  const displayItems = useMemo(() => {
    return products.filter((p) => {
      if (selectedCategory !== 'all') {
        const matchCat =
          p.categories?.id === selectedCategory || p.categories?.name === selectedCategory;
        if (!matchCat) return false;
      }
      if (!deferredSearch.trim()) return true;
      const q = deferredSearch.trim().toLowerCase();
      return (
        p.name?.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.slug?.toLowerCase().includes(q) ||
        p.brands?.name?.toLowerCase().includes(q) ||
        p.categories?.name?.toLowerCase().includes(q)
      );
    });
  }, [products, deferredSearch, selectedCategory]);

  // Quick category & product suggestions shown in the search dropdown
  const suggestedCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories.slice(0, 6);
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, search]);

  const suggestedProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name?.toLowerCase().includes(q) ||
          p.sku?.toLowerCase().includes(q) ||
          p.brands?.name?.toLowerCase().includes(q) ||
          p.categories?.name?.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [products, search]);

  // Add Product to Cart Handler (serial selector for serialized SKUs, direct qty for accessories/non-serialized)
  function handleAddProduct(product) {
    if (product.is_serialized === false) {
      const stockQty = product.inventory?.[0]?.quantity_on_hand ?? 0;
      if (stockQty <= 0) {
        setErrorMessage(`${product.name} is out of stock. Add inventory before billing.`);
        return;
      }

      const existingIdx = cart.findIndex(
        (item) => item.product_id === product.id && !item.is_serialized
      );
      if (existingIdx !== -1) {
        if (cart[existingIdx].quantity >= stockQty) {
          setErrorMessage(`Maximum available stock (${stockQty}) reached for ${product.name}.`);
          return;
        }
        setCart((prev) =>
          prev.map((item, i) =>
            i === existingIdx ? { ...item, quantity: item.quantity + 1, max_stock: stockQty } : item
          )
        );
      } else {
        setCart((prev) => [
          ...prev,
          {
            product_id: product.id,
            unit_id: null,
            name: product.name,
            sku: product.sku,
            hsn_code: product.hsn_code || (store?.code === 'mobiles' ? '8517' : '9401'),
            selling_price: parseFloat(product.selling_price) || 0,
            gst_rate: !isNaN(parseFloat(product.gst_rate)) ? parseFloat(product.gst_rate) : 18,
            is_serialized: false,
            serial_number: null,
            is_used_serial: false,
            condition_grade: null,
            max_stock: stockQty,
            quantity: 1,
          },
        ]);
      }

      setErrorMessage('');
      toast.success('Added to bill', product.name);
      scrollToBillItems();
      return;
    }

    setIsSearchFocused(false);
    setUnitModalSearch('');
    setPendingProduct(product);
    setIsUnitSelectorOpen(true);
  }

  function handleUpdateNonSerializedQty(index, nextQty) {
    setCart((prev) =>
      prev.map((item, idx) => {
        if (idx !== index || item.is_serialized) return item;
        const maxAllowed = item.max_stock || 999;
        const clamped = Math.max(1, Math.min(maxAllowed, nextQty));
        return { ...item, quantity: clamped };
      })
    );
  }

  // Core helper to add a validated serialized unit to the active bill
  function addUnitToBill(product, unit) {
    if (!product || !unit) return;

    if (cart.some((item) => item.unit_id === unit.id)) {
      setErrorMessage('This serial number unit is already added to the bill.');
      return;
    }

    const isUsedSerial = unit.status === 'sold';
    if (isUsedSerial) {
      setSettlementType('full');
      setPartialCollectedAmount('');
      setPaymentMode('cash');
      setPaymentReference('');
    }

    setCart((prev) => [
      ...prev,
      {
        product_id: product.id,
        unit_id: unit.id,
        name: product.name,
        sku: product.sku,
        hsn_code: product.hsn_code || (store?.code === 'mobiles' ? '8517' : '9401'),
        selling_price: parseFloat(product.selling_price) || 0,
        gst_rate: !isNaN(parseFloat(product.gst_rate)) ? parseFloat(product.gst_rate) : 18,
        is_serialized: true,
        serial_number: unit.serial_number,
        is_used_serial: isUsedSerial,
        condition_grade: unit.condition_grade,
        quantity: 1,
      },
    ]);

    setIsUnitSelectorOpen(false);
    setPendingProduct(null);
    setErrorMessage('');
    toast.success('Added to bill', product.name);
    scrollToBillItems();
  }

  // Handle barcode scanner Enter key (supports scanning product SKU OR exact serial barcode directly)
  async function handleSearchKeyDown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const raw = search.trim();
      const q = raw.toLowerCase();
      if (!q) return;

      // 1. Direct serial number / IMEI barcode scan match (instant bypass for active/reusable units)
      let matchingSerialUnit = allStoreUnits.find(
        (u) =>
          (u.status === 'in_stock' || u.status === 'sold') &&
          u.serial_number?.toLowerCase() === q
      );

      // Fast 1-row DB fallback if the serial was just created milliseconds ago
      if (!matchingSerialUnit && store?.id) {
        try {
          matchingSerialUnit = await findStoreUnitBySerial({ storeId: store.id, serialNumber: raw });
        } catch {
          // Ignore network error and fall through to product match
        }
      }

      if (matchingSerialUnit) {
        const parentProduct = products.find((p) => p.id === matchingSerialUnit.product_id);
        if (parentProduct) {
          addUnitToBill(parentProduct, matchingSerialUnit);
          setSearch('');
          return;
        }
      }

      // 2. Product SKU or Name match
      const exact = products.find(
        (p) => p.sku?.toLowerCase() === q || p.name?.toLowerCase() === q
      );
      const target = exact || (displayItems.length === 1 ? displayItems[0] : null);

      if (target) {
        handleAddProduct(target);
        setSearch('');
      }
    }
  }

  // Select Unit for Serialized Item from Modal
  function handleSelectUnit(unit) {
    if (!pendingProduct) return;
    addUnitToBill(pendingProduct, unit);
  }

  // Remove single line item (with Undo action in SwipeToast)
  function handleRemoveItem(index) {
    const removed = cart[index];
    setCart((prev) => prev.filter((_, i) => i !== index));
    if (removed) {
      toast.info('Removed from bill', removed.name, {
        duration: 4500,
        actionLabel: 'Undo',
        onAction: () => {
          setCart((prev) => {
            if (removed.unit_id && prev.some((it) => it.unit_id === removed.unit_id)) {
              return prev;
            }
            const next = [...prev];
            next.splice(Math.min(index, next.length), 0, removed);
            return next;
          });
        },
      });
    }
  }

  // Clear entire bill
  function handleClearBill() {
    if (cart.length > 0) {
      setResetTapHint(false);
      setIsResetModalOpen(true);
      return;
    }
    performClearBill();
  }

  function performClearBill() {
    setCart([]);
    setCurrentStep(1);
    setBillDiscountValue('');
    setCustomerType('walkin');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerGstin('');
    setCustomerCity('');
    setCustomerAddress('');
    setSettlementType('full');
    setPartialCollectedAmount('');
    setCashTendered('');
    setPaymentReference('');
    setErrorMessage('');
    setResetTapHint(false);
    setIsResetModalOpen(false);
    toast.info('Bill cleared', 'Started a fresh counter bill.');
  }

  // -------------------------------------------------------------
  // DYNAMIC FINANCIAL & DISCOUNT ENGINE
  // -------------------------------------------------------------
  const grossTotal = useMemo(() => {
    return cart.reduce((acc, item) => acc + (item.selling_price || 0) * (item.quantity || 1), 0);
  }, [cart]);

  // Bill-Level Overall Discount (Settled in Step 3)
  const billDiscountAmount = useMemo(() => {
    const val = parseFloat(billDiscountValue);
    if (isNaN(val) || val <= 0) return 0;
    if (billDiscountType === 'percent') {
      return (grossTotal * Math.min(val, 100)) / 100;
    }
    return Math.min(val, grossTotal);
  }, [billDiscountType, billDiscountValue, grossTotal]);

  const netTaxableSubtotal = Math.max(grossTotal - billDiscountAmount, 0);

  // Dynamic GST Calculation
  const totalTax = useMemo(() => {
    if (grossTotal === 0 || netTaxableSubtotal === 0) return 0;
    const ratio = grossTotal > 0 ? netTaxableSubtotal / grossTotal : 1;
    return cart.reduce((acc, item) => {
      const itemTaxable = (item.selling_price || 0) * (item.quantity || 1) * ratio;
      const rate = item.gst_rate ?? 18;
      return acc + itemTaxable * (rate / 100);
    }, 0);
  }, [cart, grossTotal, netTaxableSubtotal]);

  const cgstAmount = Math.round(totalTax / 2);
  const sgstAmount = Math.round(totalTax / 2);
  const grandTotal = Math.round(netTaxableSubtotal + cgstAmount + sgstAmount);
  const roundOff = 0;

  // Effective Collected Amount and Balance Due (Step 3 - rounded)
  const effectiveCollectedAmount = useMemo(() => {
    if (settlementType === 'full') return grandTotal;
    if (settlementType === 'pending') return 0;
    const p = parseFloat(partialCollectedAmount);
    return isNaN(p) ? 0 : Math.round(Math.min(Math.max(p, 0), grandTotal));
  }, [settlementType, grandTotal, partialCollectedAmount]);

  const balanceDueAmount = Math.round(Math.max(grandTotal - effectiveCollectedAmount, 0));

  // Cash Change Calculation
  const targetCashAmount = settlementType === 'full' ? grandTotal : effectiveCollectedAmount;
  const cashReceivedNum = parseFloat(cashTendered) || 0;
  const changeDue = Math.max(cashReceivedNum - targetCashAmount, 0);

  // Complete Sale & Generate Invoice (Step 3 Final Submission)
  async function handleCompleteSale() {
    if (cart.length === 0) {
      const msg = 'Please add at least one product to the invoice.';
      setErrorMessage(msg);
      throw new Error(msg);
    }

    if (!customerName.trim()) {
      const msg = 'Customer Name is mandatory. Please provide the customer name in Step 2.';
      setErrorMessage(msg);
      setCurrentStep(2);
      throw new Error(msg);
    }

    if (!isValidIndianPhone(customerPhone)) {
      const msg = 'A valid 10-digit mobile number is mandatory (starts with 6-9).';
      setErrorMessage(msg);
      setCurrentStep(2);
      throw new Error(msg);
    }

    if (!customerCity.trim()) {
      const msg = 'Customer City is mandatory. Please provide the city in Step 2.';
      setErrorMessage(msg);
      setCurrentStep(2);
      throw new Error(msg);
    }

    if (!customerAddress.trim()) {
      const msg = 'Customer Address is mandatory. Please provide the address in Step 2.';
      setErrorMessage(msg);
      setCurrentStep(2);
      throw new Error(msg);
    }

    if (customerType === 'registered' && !customerGstin.trim()) {
      const msg = 'Customer GSTIN is mandatory for B2B tax invoices.';
      setErrorMessage(msg);
      setCurrentStep(2);
      throw new Error(msg);
    }

    if (customerGstin.trim() && !isValidGstin(customerGstin)) {
      const msg = 'Please enter a valid 15-character GSTIN (e.g. 27ABCDE1234F1Z5).';
      setErrorMessage(msg);
      setCurrentStep(2);
      throw new Error(msg);
    }

    if (cart.some((item) => item.is_serialized && !item.unit_id)) {
      const msg = 'Serial number is required for serialized items. Remove items without a serial and add them again.';
      setErrorMessage(msg);
      setCurrentStep(1);
      throw new Error(msg);
    }

    if (hasUsedSerial && (settlementType !== 'full' || paymentMode !== 'cash')) {
      const msg = 'This bill has a used serial number, so it must be a cash bill: full payment in Cash.';
      setErrorMessage(msg);
      throw new Error(msg);
    }

    if (settlementType === 'partial' && effectiveCollectedAmount <= 0) {
      const msg = 'Please enter an amount collected now, or choose "Pay Later (Credit)".';
      setErrorMessage(msg);
      throw new Error(msg);
    }

    if (settlementType !== 'pending' && paymentMode !== 'cash' && !paymentReference.trim()) {
      const msg = `Please provide a transaction or reference number for ${
        paymentMode === 'upi' ? 'UPI' : paymentMode === 'card' ? 'Card' : 'Financing'
      } payment.`;
      setErrorMessage(msg);
      throw new Error(msg);
    }

    setErrorMessage('');

    try {
      const resolvedCustomerName = toTitleCase(customerName.trim());
      const resolvedCustomerPhone = cleanPhone(customerPhone);

      const paymentsPayload =
        effectiveCollectedAmount > 0
          ? [
              {
                payment_method: paymentMode,
                amount: Math.round(effectiveCollectedAmount),
                reference_number:
                  paymentReference.trim() ||
                  (paymentMode === 'cash' && cashReceivedNum > 0
                    ? `Cash: ${formatCurrency(cashReceivedNum)}, Change: ${formatCurrency(changeDue)}`
                    : null),
              },
            ]
          : [];

      const payload = {
        storeId: store?.id,
        customerName: resolvedCustomerName,
        customerPhone: resolvedCustomerPhone,
        customerGstin: customerGstin.trim().toUpperCase() || null,
        customerCity: toTitleCase(customerCity.trim()) || null,
        customerAddress: toTitleCase(customerAddress.trim()) || null,
        items: cart.map((item) => {
          const itemGross = (item.selling_price || 0) * (item.quantity || 1);
          const itemShareDiscount = grossTotal > 0 ? (billDiscountAmount * itemGross) / grossTotal : 0;
          const unitDiscount = item.quantity > 0 ? itemShareDiscount / item.quantity : 0;
          return {
            product_id: item.product_id,
            unit_id: item.unit_id,
            quantity: item.quantity,
            unit_price: Math.round(item.selling_price || 0),
            discount: Math.round(unitDiscount),
          };
        }),
        payments: paymentsPayload,
      };

      const result = await placeSaleMutation.mutateAsync(payload);
      const storeCode = store?.code;
      const redirectPath = storeCode ? `/admin/${storeCode}/invoices` : '/admin/invoices';
      pendingRedirectRef.current = {
        invoiceId: result.invoice_id,
        url: `${redirectPath}?print=${result.invoice_id}`,
      };
      toast.success('Bill generated', `Invoice ready for ${resolvedCustomerName}`);
      return result;
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMessage(msg);
      toast.error('Billing failed', msg);
      throw err;
    }
  }

  function handleSlideSaleDone() {
    const pending = pendingRedirectRef.current;
    if (!pending) return;

    clearTimeout(redirectTimerRef.current);
    redirectTimerRef.current = setTimeout(() => {
      pendingRedirectRef.current = null;
      setCompletedInvoiceId(pending.invoiceId);
      setCart([]);
      setCurrentStep(1);
      setSettlementType('full');
      setPartialCollectedAmount('');
      setBillDiscountValue('');
      setCustomerName('');
      setCustomerPhone('');
      setCustomerGstin('');
      setCustomerCity('');
      setCustomerAddress('');
      setCashTendered('');
      setPaymentReference('');
      navigate(pending.url);
    }, 750);
  }

  return (
    <div className="space-y-6 min-w-0 pb-12">
      {/* 1. Page Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
              POINT OF SALE
            </span>
            <span className="text-xs text-muted">•</span>
            <span className="text-xs text-brand-sage font-semibold flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-brand-sage animate-pulse" />
              Counter Billing Active
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text">
            {store?.name} Billing
          </h1>
          <p className="text-xs sm:text-sm text-muted mt-1 leading-relaxed">
            Guided 3-step checkout with catalog search, customer invoicing, and counter discount settlement.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {cart.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleClearBill}
              className="text-xs gap-1.5 text-muted hover:text-danger hover:border-danger/30 rounded-lg font-medium cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Reset Bill</span>
            </Button>
          )}
        </div>
      </div>

      {/* 2. Interactive Timeline Stepper */}
      <div className="rounded-xl border border-border bg-surface p-3.5 sm:p-4 shadow-2xs">
        <div className="flex items-center justify-between max-w-4xl mx-auto">
          {STEPS.map((s, idx) => {
            const isCurrent = currentStep === s.id;
            const isCompleted = currentStep > s.id;
            const isClickable =
              s.id < currentStep ||
              (s.id === 2 && cart.length > 0) ||
              (s.id === 3 && cart.length > 0);

            return (
              <div key={s.id} className="flex-1 flex items-center min-w-0 last:flex-initial">
                {/* Timeline Step Node Button */}
                <button
                  type="button"
                  disabled={!isClickable && !isCurrent}
                  onClick={() => {
                    if (s.id === 2 && cart.length === 0) return;
                    if (s.id === 3) {
                      if (cart.length === 0) return;
                      if (!customerName.trim()) {
                        setErrorMessage('Customer Name is mandatory before proceeding to payment.');
                        setCurrentStep(2);
                        return;
                      }
                      if (!isValidIndianPhone(customerPhone)) {
                        setErrorMessage('A valid 10-digit customer mobile number is mandatory (starts with 6-9).');
                        setCurrentStep(2);
                        return;
                      }
                      if (customerType === 'registered' && !customerGstin.trim()) {
                        setErrorMessage('Customer GSTIN is mandatory for B2B billing.');
                        setCurrentStep(2);
                        return;
                      }
                      if (customerGstin.trim() && !isValidGstin(customerGstin)) {
                        setErrorMessage('Please enter a valid 15-character GSTIN (e.g. 27ABCDE1234F1Z5).');
                        setCurrentStep(2);
                        return;
                      }
                      if (!customerAddress.trim()) {
                        setErrorMessage('Customer Address is mandatory before proceeding to payment.');
                        setCurrentStep(2);
                        return;
                      }
                    }
                    setCurrentStep(s.id);
                    setErrorMessage('');
                  }}
                  className={cn(
                    'flex items-center gap-2.5 sm:gap-3 text-left focus:outline-none transition-all select-none shrink-0',
                    isClickable || isCurrent ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                  )}
                >
                  {/* Timeline Circle Marker */}
                  <div
                    className={cn(
                      'w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all border-2',
                      isCompleted && 'bg-brand-sage text-white border-brand-sage shadow-2xs',
                      isCurrent && 'bg-accent text-accent-fg border-accent ring-4 ring-accent/15 shadow-2xs',
                      !isCurrent && !isCompleted && 'bg-surface text-muted border-border'
                    )}
                  >
                    {isCompleted ? (
                      <Check size={14} className="stroke-[3]" />
                    ) : (
                      <span>{s.id}</span>
                    )}
                  </div>

                  {/* Step Label & Subtitle */}
                  <div className="min-w-0">
                    <div
                      className={cn(
                        'text-xs sm:text-sm leading-tight truncate',
                        isCurrent
                          ? 'font-bold text-text'
                          : isCompleted
                          ? 'font-semibold text-text'
                          : 'font-medium text-muted'
                      )}
                    >
                      {s.label}
                    </div>
                    <div className="text-[11px] text-muted truncate mt-0.5 hidden xs:block">
                      {s.id === 1 && `${cart.length} ${cart.length === 1 ? 'item' : 'items'}`}
                      {s.id === 2 && (customerType === 'walkin' ? 'Walk-in B2C' : 'Registered B2B')}
                      {s.id === 3 && formatCurrency(grandTotal)}
                    </div>
                  </div>
                </button>

                {/* Timeline Connecting Line */}
                {idx < STEPS.length - 1 && (
                  <div className="flex-1 mx-2 sm:mx-4 h-0.5 bg-border relative overflow-hidden">
                    <div
                      className="h-full bg-accent transition-all duration-300"
                      style={{ width: currentStep > s.id ? '100%' : '0%' }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Global Error Banner */}
      {errorMessage && (
        <div className="p-3.5 rounded-lg border border-danger/30 bg-danger/10 text-danger text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            className="text-xs font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* STEP 1: CART, PRODUCT CATALOG & LINE-ITEM DISCOUNTS           */}
      {/* ------------------------------------------------------------- */}
      {currentStep === 1 && (
        <div className="space-y-6">
          {/* Quick Mobile Cart Bar so cashiers can proceed without scrolling past the catalog */}
          {cart.length > 0 && (
            <div className="sm:hidden sticky top-0 z-20 p-3 rounded-xl border border-brand-sage-border bg-surface shadow-xs flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-brand-sage-text">
                  {cart.length} {cart.length === 1 ? 'item' : 'items'} in bill
                </div>
                <div className="text-base font-bold font-mono text-text truncate">
                  {formatCurrency(grandTotal)}
                </div>
              </div>
              <Button
                size="sm"
                type="button"
                onClick={() => {
                  setErrorMessage('');
                  setCurrentStep(2);
                }}
                className="gap-1.5 text-xs font-semibold shrink-0"
              >
                <span>Customer</span>
                <ArrowRight size={13} />
              </Button>
            </div>
          )}

          {/* Barcode Search & Category Filters */}
          <Card
            ref={searchContainerRef}
            className="p-4 sm:p-5 rounded-xl border border-border bg-surface space-y-3.5 shadow-2xs scroll-mt-4"
          >
            {/* Row 1: Full-width usable search & barcode bar with live category/product suggestions */}
            <div className="relative w-full">
              <div className="relative flex items-center">
                <Search size={16} className="absolute left-3.5 text-muted pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onFocus={() => setIsSearchFocused(true)}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setIsSearchFocused(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setIsSearchFocused(false);
                      return;
                    }
                    handleSearchKeyDown(e);
                  }}
                  placeholder="Search product name, SKU, brand, category, or scan barcode..."
                  className="w-full h-11 pl-10 pr-24 py-2 rounded-xl border border-border bg-bg text-base sm:text-sm text-text placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand-sage/25 focus:border-brand-sage transition-all"
                />

                <div className="absolute right-2.5 flex items-center gap-1.5">
                  {search ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        searchInputRef.current?.focus();
                      }}
                      className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-muted hover:text-text hover:bg-surface cursor-pointer transition-colors"
                      aria-label="Clear search"
                      title="Clear search"
                    >
                      <X size={14} />
                    </button>
                  ) : (
                    <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border bg-surface text-[10px] font-mono font-semibold text-muted select-none">
                      <Barcode size={12} />
                      <span>F2</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Live Category & Product Suggestions Dropdown */}
              {isSearchFocused && (suggestedCategories.length > 0 || suggestedProducts.length > 0) && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-border bg-surface shadow-lg z-30 overflow-hidden max-h-80 overflow-y-auto">
                  {suggestedCategories.length > 0 && (
                    <div className="p-2.5 border-b border-border/70 space-y-2">
                      <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                        {search.trim() ? 'Matching Categories' : 'Browse by Category'}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {suggestedCategories.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              setSelectedCategory(cat.id);
                              setSearch('');
                              setIsSearchFocused(false);
                            }}
                            className={cn(
                              'px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap',
                              selectedCategory === cat.id
                                ? 'bg-accent text-accent-fg border-accent'
                                : 'bg-surface-subtle text-text border-border hover:border-brand-sage hover:text-brand-sage-text'
                            )}
                          >
                            {cat.name} <span className="opacity-70 font-mono text-[10px]">({cat.count})</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {search.trim() && (
                    <div className="p-1.5">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                        Matching Products ({suggestedProducts.length})
                      </div>
                      {suggestedProducts.length === 0 ? (
                        <div className="px-3 py-4 text-center text-xs text-muted">
                          No products match &ldquo;{search}&rdquo;. Press Enter if scanning a serial barcode.
                        </div>
                      ) : (
                        <div className="divide-y divide-border/50">
                          {suggestedProducts.map((p) => {
                            const stockQty = p.inventory?.[0]?.quantity_on_hand ?? 0;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  handleAddProduct(p);
                                  setSearch('');
                                }}
                                className="w-full px-2.5 py-2 flex items-center justify-between gap-3 hover:bg-surface-subtle rounded-lg transition-colors text-left cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-text truncate">{p.name}</div>
                                  <div className="text-[11px] text-muted font-mono truncate">
                                    {p.sku}
                                    {p.categories?.name ? ` • ${p.categories.name}` : ''}
                                    {` • Stock: ${stockQty}`}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="text-xs font-bold font-mono text-text">
                                    {formatCurrency(p.selling_price)}
                                  </span>
                                  <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded-md bg-accent text-accent-fg">
                                    <Plus size={10} /> Add
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Row 2: Full-width Category Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap pb-1 sm:pb-0 text-xs max-w-full no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={cn(
                    'px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap cursor-pointer transition-colors border shadow-2xs shrink-0',
                    selectedCategory === 'all'
                      ? 'bg-accent text-accent-fg border-accent'
                      : 'bg-surface text-muted hover:text-text border-border'
                  )}
                >
                  All ({products.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={cn(
                      'px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap cursor-pointer transition-colors border shadow-2xs shrink-0',
                      selectedCategory === cat.id
                        ? 'bg-accent text-accent-fg border-accent'
                        : 'bg-surface text-muted hover:text-text border-border'
                    )}
                  >
                    {cat.name} ({cat.count})
                  </button>
                ))}
              </div>

              {(search || selectedCategory !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSelectedCategory('all');
                  }}
                  className="text-xs font-medium text-muted hover:text-text inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                >
                  <RotateCcw size={12} />
                  <span>Reset filters</span>
                </button>
              )}
            </div>
          </Card>

          {/* Available Items Cards Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-2">
                <Package size={14} className="text-text" />
                <span>Available Store Items</span>
                <Badge variant="outline" className="text-[10px] font-mono">
                  {displayItems.length} products
                </Badge>
              </span>
              <span className="text-[11px] text-muted hidden sm:inline">
                Click any item to add directly to the bill
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {displayItems.map((p) => {
                const stockQty = p.inventory?.[0]?.quantity_on_hand ?? 0;
                return (
                  <div
                    key={p.id}
                    onClick={() => handleAddProduct(p)}
                    className="group relative p-3 rounded-xl border border-border bg-surface hover:border-brand-sage hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between shadow-2xs"
                  >
                    <div>
                      {/* Compact Product Image Container */}
                      <div className="relative w-full aspect-[16/10] rounded-lg bg-surface-subtle border border-border/80 overflow-hidden flex items-center justify-center mb-2.5 group-hover:border-brand-sage/50 transition-colors">
                        <ProductThumbnail
                          imageUrl={p.image_url}
                          sku={p.sku}
                          name={p.name}
                        />

                        {/* Floating Stock Badge */}
                        <span
                          className={cn(
                            'absolute top-1.5 right-1.5 z-10 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border shadow-2xs',
                            stockQty > 2
                              ? 'bg-surface/95 text-brand-sage-text border-brand-sage-border'
                              : stockQty > 0
                              ? 'bg-surface/95 text-brand-gold-text border-brand-gold-border'
                              : 'bg-surface/95 text-brand-crimson-text border-brand-crimson-border'
                          )}
                        >
                          Stock: {stockQty}
                        </span>
                        {p.is_serialized === false && (
                          <span className="absolute top-1.5 left-1.5 z-10 text-[9px] font-semibold px-1.5 py-0.5 rounded border bg-surface/95 border-border text-muted shadow-2xs">
                            Direct Qty
                          </span>
                        )}
                      </div>

                      {/* Product Identification */}
                      <div className="space-y-1">
                        <div className="text-[10px] font-mono text-muted uppercase tracking-wider truncate">
                          {p.sku}
                        </div>
                        <div
                          className="text-xs font-semibold text-text line-clamp-1 leading-snug group-hover:text-brand-sage transition-colors"
                          title={p.name}
                        >
                          {p.name}
                        </div>
                      </div>
                    </div>

                    {/* Pricing & Add Row */}
                    <div className="pt-2 mt-2 border-t border-border/60 flex items-center justify-between">
                      <div>
                        <div className="font-bold font-mono text-xs sm:text-sm text-text">
                          {formatCurrency(p.selling_price)}
                        </div>
                        <div className="text-[10px] text-muted leading-tight">
                          +{p.gst_rate ?? 18}% GST
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-border bg-surface text-text group-hover:bg-accent group-hover:text-accent-fg group-hover:border-accent transition-colors">
                        <Plus size={11} />
                        <span>Add</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Bill Cart */}
          <div
            ref={billItemsRef}
            className={cn(
              'rounded-xl border bg-surface p-4 sm:p-5 space-y-4 shadow-2xs scroll-mt-4 transition-all duration-300',
              highlightBillItems
                ? 'border-brand-sage ring-2 ring-brand-sage/25'
                : 'border-border'
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <ShoppingBag size={16} className="text-brand-sage" />
                <h2 className="text-base sm:text-lg font-bold text-text">
                  Bill Items
                </h2>
                <Badge variant="default" className="text-xs font-mono">
                  {cart.length} {cart.length === 1 ? 'line' : 'lines'}
                </Badge>
              </div>
              <button
                type="button"
                onClick={scrollToSearch}
                className="text-xs font-medium text-brand-sage hover:text-brand-sage-hover inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <ArrowUp size={13} />
                <span>Add More Items</span>
              </button>
            </div>

            {cart.length === 0 ? (
              <div className="py-12 text-center space-y-2 border border-dashed border-border rounded-xl">
                <ShoppingBag size={28} className="text-muted mx-auto" />
                <p className="text-xs font-semibold text-text">Your bill is currently empty</p>
                <p className="text-[11px] text-muted max-w-sm mx-auto">
                  Scan a barcode above or click on any available product to add it to this bill.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs divide-y divide-border min-w-130">
                    <thead>
                      <tr className="text-[10px] uppercase font-semibold text-muted bg-surface-subtle">
                        <th className="py-2.5 px-3">Item Description</th>
                        <th className="py-2.5 px-3 text-right">MRP (₹)</th>
                        <th className="py-2.5 px-3 text-center">Quantity</th>
                        <th className="py-2.5 px-3 text-center">GST %</th>
                        <th className="py-2.5 px-3 text-right">Line Total (₹)</th>
                        <th className="py-2.5 px-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {cart.map((item, idx) => {
                        const lineTaxable = (item.selling_price || 0) * (item.quantity || 1);
                        const lineTotal = Math.round(lineTaxable * (1 + (item.gst_rate / 100)));

                        return (
                          <tr key={item.unit_id || `${item.product_id}-${idx}`} className="hover:bg-surface-subtle/40 transition-colors">
                            <td className="py-3 px-3 min-w-48">
                              <div className="font-bold text-text text-sm">{item.name}</div>
                              <div className="text-xs text-muted font-mono flex items-center gap-1.5 mt-0.5">
                                <span>SKU: {item.sku}</span>
                                {item.serial_number && (
                                  <>
                                    <span>•</span>
                                    <span className={cn('font-semibold', item.is_used_serial ? 'text-amber-700' : 'text-brand-sage')}>
                                      S/N: {item.serial_number}
                                    </span>
                                  </>
                                )}
                                {item.is_used_serial && (
                                  <Badge variant="warning" className="text-[9px] px-1.5 py-0 uppercase">
                                    Used • Cash bill only
                                  </Badge>
                                )}
                              </div>
                            </td>

                            <td className="py-3 px-3 text-right font-mono font-semibold text-sm text-text whitespace-nowrap">
                              {formatCurrency(item.selling_price)}
                            </td>

                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              {item.is_serialized ? (
                                <span className="font-mono font-semibold px-2 py-0.5 bg-surface-subtle border border-border rounded text-xs">
                                  1
                                </span>
                              ) : (
                                <div className="inline-flex items-center border border-border rounded bg-surface">
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateNonSerializedQty(idx, item.quantity - 1)}
                                    disabled={item.quantity <= 1}
                                    className="px-1.5 py-0.5 text-xs font-bold text-muted hover:text-text disabled:opacity-40 cursor-pointer"
                                    aria-label="Decrease item quantity"
                                  >
                                    -
                                  </button>
                                  <span className="font-mono font-semibold px-2 py-0.5 text-xs">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateNonSerializedQty(idx, item.quantity + 1)}
                                    disabled={item.max_stock && item.quantity >= item.max_stock}
                                    className="px-1.5 py-0.5 text-xs font-bold text-muted hover:text-text disabled:opacity-40 cursor-pointer"
                                    aria-label="Increase item quantity"
                                  >
                                    +
                                  </button>
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-3 text-center font-mono text-muted text-xs whitespace-nowrap">
                              {item.gst_rate}%
                            </td>

                            <td className="py-3 px-3 text-right font-mono font-bold text-base text-text whitespace-nowrap">
                              {formatCurrency(lineTotal)}
                            </td>

                            <td className="py-3 px-2 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(idx)}
                                className="p-1 text-muted hover:text-danger rounded hover:bg-danger/10 cursor-pointer transition-colors"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Step 1 Footer Action Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-border">
                  <div className="space-y-1">
                    <div className="text-xs text-muted">
                      Gross Subtotal: <strong className="font-mono text-text text-sm">{formatCurrency(grossTotal)}</strong>
                    </div>
                    <div className="text-sm text-muted">
                      Estimated Total:{' '}
                      <strong className="text-lg sm:text-xl font-extrabold text-text font-mono ml-1">
                        {formatCurrency(grandTotal)}
                      </strong>
                    </div>
                  </div>

                  <Button
                    size="lg"
                    type="button"
                    onClick={() => {
                      if (cart.length === 0) {
                        setErrorMessage('Please add at least one item to proceed.');
                        return;
                      }
                      setErrorMessage('');
                      setCurrentStep(2);
                    }}
                    className="rounded-lg gap-2 text-xs font-semibold px-6 shadow-2xs cursor-pointer"
                  >
                    <span>Proceed to Customer Details ({cart.length} {cart.length === 1 ? 'item' : 'items'})</span>
                    <ArrowRight size={14} />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* STEP 2: CUSTOMER & DELIVERY INVOICE DETAILS                   */}
      {/* ------------------------------------------------------------- */}
      {currentStep === 2 && (
        <div className="space-y-6">
          <Card className="p-5 sm:p-6 rounded-xl border border-border bg-surface space-y-5 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-text flex items-center gap-2">
                  <User size={16} className="text-brand-sage" />
                  <span>Customer & GST Invoice Details</span>
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Select Walk-in B2C for instantaneous counter sales or fill GSTIN for registered tax invoicing.
                </p>
              </div>

              {/* Quick Customer Type Selector */}
              <div className="inline-flex rounded-lg border border-border bg-surface-subtle p-1 text-xs overflow-x-auto max-w-full no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setCustomerType('walkin');
                    setCustomerName('Walk-in Customer');
                    setCustomerGstin('');
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-md font-semibold cursor-pointer transition-colors text-xs flex items-center gap-1.5',
                    customerType === 'walkin'
                      ? 'bg-accent text-accent-fg shadow-2xs'
                      : 'text-muted hover:text-text'
                  )}
                >
                  <User size={13} />
                  <span>Quick Walk-in (B2C)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCustomerType('registered');
                    if (customerName === 'Walk-in Customer') setCustomerName('');
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-md font-semibold cursor-pointer transition-colors text-xs flex items-center gap-1.5',
                    customerType === 'registered'
                      ? 'bg-accent text-accent-fg shadow-2xs'
                      : 'text-muted hover:text-text'
                  )}
                >
                  <Building size={13} />
                  <span>Business / GSTIN (B2B)</span>
                </button>
              </div>
            </div>

            {/* Inputs Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Input
                id="pos-customer-name"
                label="Customer Name"
                titleCase
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="e.g. Rahul Sharma"
                required
              />

              <Input
                id="pos-customer-phone"
                label="Mobile Number"
                type="tel"
                value={customerPhone}
                onChange={(e) => {
                  setCustomerPhone(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="e.g. 9370011653"
                maxLength={10}
                required
              />

              <Input
                id="pos-customer-gstin"
                label={customerType === 'registered' ? 'Customer GSTIN (Required B2B)' : 'Customer GSTIN (Optional B2B)'}
                value={customerGstin}
                onChange={(e) => {
                  setCustomerGstin(e.target.value.toUpperCase());
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="e.g. 27ABCDE1234F1Z5"
                maxLength={15}
                required={customerType === 'registered'}
                className="font-mono uppercase"
              />
            </div>

            {/* Repeat Customer Auto-Fill Suggestions */}
            {customerMatches.length > 0 && (
              <div className="p-2.5 rounded-lg border border-border bg-surface-subtle flex items-center gap-2 flex-wrap text-xs">
                <span className="text-[11px] font-semibold text-muted uppercase tracking-wider shrink-0">
                  Recent Customers:
                </span>
                {customerMatches.map((match) => (
                  <button
                    key={match.phone}
                    type="button"
                    onClick={() => {
                      setCustomerName(toTitleCase(match.name));
                      setCustomerPhone(match.phone);
                      setCustomerGstin(match.gstin || '');
                      if (match.city) setCustomerCity(toTitleCase(match.city));
                      if (match.address) setCustomerAddress(toTitleCase(match.address));
                      setCustomerType(match.gstin ? 'registered' : 'walkin');
                      if (errorMessage) setErrorMessage('');
                    }}
                    className="px-2.5 py-1 rounded-md border border-border bg-surface hover:border-brand-sage text-text cursor-pointer transition-colors font-medium"
                  >
                    {toTitleCase(match.name)}
                    {match.city ? ` • ${toTitleCase(match.city)}` : ''} • <span className="font-mono text-muted">{match.phone}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Customer City & Address */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted">Customer City &amp; Delivery / Billing Address</span>
                <button
                  type="button"
                  onClick={() => {
                    setCustomerCity('Bhusawal');
                    setCustomerAddress('Showroom Counter Pickup, Khadka Road, Bhusawal');
                    if (errorMessage) setErrorMessage('');
                  }}
                  className="text-[11px] font-semibold text-brand-sage-text hover:underline cursor-pointer"
                >
                  Use Bhusawal Counter Pickup
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <Input
                    id="pos-customer-city"
                    label="City"
                    titleCase
                    value={customerCity}
                    onChange={(e) => {
                      setCustomerCity(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder="e.g. Bhusawal, Jalgaon"
                    required
                  />
                </div>
                <div className="sm:col-span-8">
                  <Input
                    id="pos-customer-address"
                    label="Address"
                    titleCase
                    value={customerAddress}
                    onChange={(e) => {
                      setCustomerAddress(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder="e.g. Khadka Road, Near Station, Bhusawal"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Mini Bill Preview Strip */}
            <div className="p-3.5 rounded-xl border border-border bg-surface-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2.5">
                <Receipt size={17} className="text-brand-sage shrink-0" />
                <span className="text-muted">
                  Billing <strong className="text-text font-semibold">{cart.length} items</strong> for{' '}
                  <strong className="text-text font-mono font-bold text-base sm:text-lg">{formatCurrency(grandTotal)}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="text-xs text-brand-sage hover:underline font-semibold cursor-pointer"
              >
                Modify Cart Items
              </button>
            </div>

            {/* Step 2 Navigation Buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-border">
              <Button
                variant="outline"
                type="button"
                onClick={() => setCurrentStep(1)}
                className="rounded-lg gap-2 text-xs font-medium cursor-pointer"
              >
                <ArrowLeft size={14} />
                <span>Back to Cart</span>
              </Button>

              <Button
                type="button"
                onClick={() => {
                  if (!customerName.trim()) {
                    setErrorMessage('Customer Name is mandatory. Please enter Customer Name.');
                    return;
                  }
                  if (!isValidIndianPhone(customerPhone)) {
                    setErrorMessage('A valid 10-digit mobile number is mandatory (starts with 6-9).');
                    return;
                  }
                  if (customerType === 'registered' && !customerGstin.trim()) {
                    setErrorMessage('Customer GSTIN is mandatory for B2B billing.');
                    return;
                  }
                  if (customerGstin.trim() && !isValidGstin(customerGstin)) {
                    setErrorMessage('Please enter a valid 15-character GSTIN (e.g. 27ABCDE1234F1Z5).');
                    return;
                  }
                  if (!customerCity.trim()) {
                    setErrorMessage('Customer City is mandatory. Please enter the city.');
                    return;
                  }
                  if (!customerAddress.trim()) {
                    setErrorMessage('Customer Address is mandatory. Please enter the address.');
                    return;
                  }
                  setErrorMessage('');
                  setCurrentStep(3);
                }}
                className="rounded-lg gap-2 text-xs font-semibold px-6 shadow-2xs cursor-pointer"
              >
                <span>Proceed to Payment & Settlement</span>
                <ArrowRight size={14} />
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* STEP 3: TENDER SELECTION, CHANGE CALCULATOR & PRINT INVOICE  */}
      {/* ------------------------------------------------------------- */}
      {currentStep === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column (col-span-7): Tender & Payment Selection */}
          <div className="lg:col-span-7 flex flex-col min-w-0">
            <Card className="h-full p-5 sm:p-6 rounded-xl border border-border bg-surface flex flex-col gap-5 shadow-2xs">
              <div className="pb-3 border-b border-border">
                <h2 className="text-base sm:text-lg font-bold text-text flex items-center gap-2">
                  <Coins size={16} className="text-brand-sage" />
                  <span>Payment Tender & Collection</span>
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Select payment instrument, manage partial/pending terms, and calculate change return.
                </p>
              </div>

              {hasUsedSerial && (
                <div className="p-3 rounded-lg border border-pastel-amber-border bg-pastel-amber text-pastel-amber-text text-xs flex items-start gap-2">
                  <AlertCircle size={14} className="shrink-0 mt-px" />
                  <span>
                    This bill has a used serial number, so it can only be a <strong>cash bill</strong>: full payment in
                    Cash. The used serial is removed once this bill is saved. Remove it from the cart to bill by UPI,
                    card, EMI, partial or credit.
                  </span>
                </div>
              )}

              {/* Settlement Terms Selector: Full vs Partial vs Pay Later */}
              <div className="p-3.5 rounded-xl border border-border bg-surface-subtle space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-text">Payment Settlement Term</span>
                  <Badge
                    variant={settlementType === 'full' ? 'success' : settlementType === 'partial' ? 'amber' : 'outline'}
                    className="text-[10px] font-mono uppercase"
                  >
                    {settlementType === 'full'
                      ? 'Full Payment'
                      : settlementType === 'partial'
                      ? 'Partial / Token'
                      : 'Credit / Udhaar'}
                  </Badge>
                </div>

                <div className="grid grid-cols-1 xs:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSettlementType('full');
                      setPartialCollectedAmount('');
                    }}
                    className={cn(
                      'p-2 rounded-lg border text-xs font-semibold transition-all text-center cursor-pointer',
                      settlementType === 'full'
                        ? 'bg-accent text-accent-fg border-accent font-bold shadow-2xs'
                        : 'border-border bg-surface text-muted hover:text-text'
                    )}
                  >
                    Full Payment
                  </button>

                  <button
                    type="button"
                    disabled={hasUsedSerial}
                    onClick={() => {
                      setSettlementType('partial');
                      if (!partialCollectedAmount) {
                        setPartialCollectedAmount(Math.round(grandTotal / 2).toString());
                      }
                    }}
                    className={cn(
                      'p-2 rounded-lg border text-xs font-semibold transition-all text-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                      settlementType === 'partial'
                        ? 'bg-amber-600 text-white border-amber-600 font-bold shadow-2xs'
                        : 'border-border bg-surface text-muted hover:text-text'
                    )}
                  >
                    Partial / Token
                  </button>

                  <button
                    type="button"
                    disabled={hasUsedSerial}
                    onClick={() => {
                      setSettlementType('pending');
                      setPartialCollectedAmount('0');
                    }}
                    className={cn(
                      'p-2 rounded-lg border text-xs font-semibold transition-all text-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                      settlementType === 'pending'
                        ? 'bg-brand-crimson text-white border-brand-crimson font-bold shadow-2xs'
                        : 'border-border bg-surface text-muted hover:text-text'
                    )}
                  >
                    Pay Later (Credit)
                  </button>
                </div>

                {settlementType === 'partial' && (
                  <div className="pt-2 border-t border-border/50 space-y-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="partial-collected" className="text-xs font-medium text-text">
                        Amount Collected Now (Advance / Token)
                      </label>
                      <span className="text-[11px] font-mono text-muted">
                        Bill: {formatCurrency(grandTotal)}
                      </span>
                    </div>
                    <Input
                      id="partial-collected"
                      formatCommas
                      value={partialCollectedAmount}
                      onChange={(e) => setPartialCollectedAmount(e.target.value)}
                      placeholder="e.g. 10,000"
                      className="font-mono text-sm font-bold"
                    />
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-muted">Balance Due (Credit):</span>
                      <span className="font-mono font-bold text-danger">
                        {formatCurrency(balanceDueAmount)}
                      </span>
                    </div>
                  </div>
                )}

                {settlementType === 'pending' && (
                  <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 text-xs space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <AlertCircle size={13} className="shrink-0" />
                      <span>100% Pending / Credit (Udhaar) Bill</span>
                    </div>
                    <p className="text-[11px]">
                      No payment will be collected now. Full amount of <strong>{formatCurrency(grandTotal)}</strong> will remain outstanding on the customer account ledger.
                    </p>
                  </div>
                )}
              </div>

              {/* Payment Mode Selector Tabs (Hidden if 100% pending) */}
              {settlementType !== 'pending' && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMode('cash')}
                      className={cn(
                        'p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-2 cursor-pointer transition-all',
                        paymentMode === 'cash'
                          ? 'border-accent bg-accent text-accent-fg shadow-2xs'
                          : 'border-border bg-surface text-muted hover:text-text hover:bg-surface-subtle'
                      )}
                    >
                      <Banknote size={18} />
                      <span>Cash Register</span>
                    </button>

                    <button
                      type="button"
                      disabled={hasUsedSerial}
                      onClick={() => setPaymentMode('upi')}
                      className={cn(
                        'p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed',
                        paymentMode === 'upi'
                          ? 'border-accent bg-accent text-accent-fg shadow-2xs'
                          : 'border-border bg-surface text-muted hover:text-text hover:bg-surface-subtle'
                      )}
                    >
                      <QrCode size={18} />
                      <span>UPI / QR Scan</span>
                    </button>

                    <button
                      type="button"
                      disabled={hasUsedSerial}
                      onClick={() => setPaymentMode('card')}
                      className={cn(
                        'p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed',
                        paymentMode === 'card'
                          ? 'border-accent bg-accent text-accent-fg shadow-2xs'
                          : 'border-border bg-surface text-muted hover:text-text hover:bg-surface-subtle'
                      )}
                    >
                      <CreditCard size={18} />
                      <span>Card / POS Swipe</span>
                    </button>

                    <button
                      type="button"
                      disabled={hasUsedSerial}
                      onClick={() => setPaymentMode('emi')}
                      className={cn(
                        'p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed',
                        paymentMode === 'emi'
                          ? 'border-accent bg-accent text-accent-fg shadow-2xs'
                          : 'border-border bg-surface text-muted hover:text-text hover:bg-surface-subtle'
                      )}
                    >
                      <FileCheck2 size={18} />
                      <span>Consumer EMI</span>
                    </button>
                  </div>

                  {/* Mode-Specific Payment Inputs */}
                  {paymentMode === 'cash' && (
                    <div className="p-4 rounded-xl border border-border bg-surface-subtle space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-text uppercase tracking-wider">
                          Cash Tender Calculator
                        </span>
                        <span className="text-[11px] text-muted font-mono">
                          Collect: {formatCurrency(targetCashAmount)}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                        <div>
                          <Input
                            id="pos-cash-tendered"
                            label="Cash Received From Customer (₹)"
                            formatCommas
                            value={cashTendered}
                            onChange={(e) => setCashTendered(e.target.value)}
                            placeholder={`e.g. ${formatIndianNumber(targetCashAmount)}`}
                            className="text-base font-mono font-bold"
                          />

                          {/* Quick Denomination Pills */}
                          <div className="flex items-center gap-1.5 mt-2 flex-wrap text-xs">
                            <button
                              type="button"
                              onClick={() => setCashTendered(String(targetCashAmount))}
                              className="px-2 py-0.5 rounded bg-surface border border-border text-[11px] font-mono hover:bg-surface-hover cursor-pointer"
                            >
                              Exact ({formatCurrency(targetCashAmount)})
                            </button>
                            {targetCashAmount < 500 && (
                              <button
                                type="button"
                                onClick={() => setCashTendered('500')}
                                className="px-2 py-0.5 rounded bg-surface border border-border text-[11px] font-mono hover:bg-surface-hover cursor-pointer"
                              >
                                ₹500
                              </button>
                            )}
                            {targetCashAmount < 2000 && (
                              <button
                                type="button"
                                onClick={() => setCashTendered('2000')}
                                className="px-2 py-0.5 rounded bg-surface border border-border text-[11px] font-mono hover:bg-surface-hover cursor-pointer"
                              >
                                ₹2,000
                              </button>
                            )}
                            {targetCashAmount < 5000 && (
                              <button
                                type="button"
                                onClick={() => setCashTendered('5000')}
                                className="px-2 py-0.5 rounded bg-surface border border-border text-[11px] font-mono hover:bg-surface-hover cursor-pointer"
                              >
                                ₹5,000
                              </button>
                            )}
                            {targetCashAmount < 10000 && (
                              <button
                                type="button"
                                onClick={() => setCashTendered('10000')}
                                className="px-2 py-0.5 rounded bg-surface border border-border text-[11px] font-mono hover:bg-surface-hover cursor-pointer"
                              >
                                ₹10,000
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setCashTendered(String(Math.ceil(targetCashAmount / 500) * 500))}
                              className="px-2 py-0.5 rounded bg-surface border border-border text-[11px] font-mono hover:bg-surface-hover cursor-pointer"
                            >
                              Round Up
                            </button>
                          </div>
                        </div>

                        {/* Change Return Result Box */}
                        <div className="p-3.5 rounded-lg border border-border bg-surface text-center space-y-1">
                          <span className="text-[10px] uppercase font-semibold tracking-wider text-muted block">
                            Change Return to Customer
                          </span>
                          <div
                            className={cn(
                              'text-2xl font-bold font-mono',
                              changeDue > 0 ? 'text-brand-sage' : 'text-text'
                            )}
                          >
                            {formatCurrency(changeDue)}
                          </div>
                          <span className="text-[10px] text-muted block">
                            {cashReceivedNum >= targetCashAmount
                              ? 'Collect cash & return change'
                              : 'Awaiting cash receipt'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {paymentMode === 'upi' && (
                    <div className="p-4 rounded-xl border border-border bg-surface-subtle space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-text">
                        <QrCode size={15} className="text-brand-sage" />
                        <span>Instant UPI / QR Code Settlement</span>
                      </div>
                      <Input
                        id="pos-upi-ref"
                        label="UPI UTR / Bank Reference Number"
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="e.g. 428901928374 (12-digit UTR)"
                        required
                      />
                      <p className="text-[11px] text-muted">
                        Ask customer to scan store QR for <strong>{formatCurrency(targetCashAmount)}</strong> and enter the 12-digit UTR.
                      </p>
                    </div>
                  )}

                  {paymentMode === 'card' && (
                    <div className="p-4 rounded-xl border border-border bg-surface-subtle space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-text">
                        <CreditCard size={15} className="text-purple-600" />
                        <span>Card POS Swipe Terminal</span>
                      </div>
                      <Input
                        id="pos-card-ref"
                        label="POS Authorization / Slip Number"
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="e.g. TXN-948291 / AUTH-0482"
                        required
                      />
                      <p className="text-[11px] text-muted">
                        Swipe or tap customer card on EDC terminal for <strong>{formatCurrency(targetCashAmount)}</strong>.
                      </p>
                    </div>
                  )}

                  {paymentMode === 'emi' && (
                    <div className="p-4 rounded-xl border border-border bg-surface-subtle space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-text">
                        <FileCheck2 size={15} className="text-blue-600" />
                        <span>Financier Consumer Loan / EMI</span>
                      </div>
                      <Input
                        id="pos-emi-ref"
                        label="Financier Loan Approval / File ID"
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="e.g. BAJAJ-DO-948291 / HDFC-F-0482"
                        required
                      />
                    </div>
                  )}
                </>
              )}

              {/* Customer Delivery Confirmation */}
              <div className="mt-auto p-3.5 rounded-xl border border-border bg-surface-subtle text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-text">Invoiced To:</span>
                  <button
                    type="button"
                    onClick={() => setCurrentStep(2)}
                    className="text-brand-sage hover:underline cursor-pointer"
                  >
                    Edit Customer Info
                  </button>
                </div>
                <div className="text-text font-medium">
                  {customerName.trim() || 'Walk-in Customer (B2C)'}
                  {customerPhone && ` • ${customerPhone}`}
                </div>
                {customerAddress && (
                  <div className="text-[11px] text-muted">
                    <span className="font-semibold text-text">Address:</span> {customerAddress}
                  </div>
                )}
                {customerGstin && (
                  <div className="text-[11px] font-mono text-muted">
                    GSTIN: {customerGstin.toUpperCase()}
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Right Column (col-span-5): Final Financial Ledger Summary */}
          <div className="lg:col-span-5 flex flex-col min-w-0">
            <Card className="h-full p-5 sm:p-6 rounded-xl border border-border bg-surface flex flex-col gap-4 shadow-2xs">
              <div className="pb-3 border-b border-border">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted block">
                  ORDER SUMMARY
                </span>
                <h3 className="text-base font-semibold text-text mt-0.5">
                  Tax Invoice Settlement
                </h3>
              </div>

              {/* Item Lines Summary */}
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {cart.map((it, idx) => {
                  const lineTotal = Math.round((it.selling_price || 0) * (it.quantity || 1) * (1 + (it.gst_rate || 0) / 100));

                  return (
                    <div key={idx} className="flex items-center justify-between text-sm py-1.5 border-b border-border/50">
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold text-text text-sm truncate">{it.name}</div>
                        <div className="text-xs text-muted">
                          Qty: {it.quantity} × {formatCurrency(it.selling_price)}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-sm sm:text-base text-text shrink-0">
                        {formatCurrency(lineTotal)}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Special Discount / Concession in Step 3 */}
              <div className="p-3.5 rounded-xl border border-border bg-surface-subtle space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
                    <Tag size={13} className="text-brand-sage shrink-0" />
                    <span>Special Discount / Concession</span>
                  </div>
                  {billDiscountAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => setBillDiscountValue('')}
                      className="text-[10px] text-muted hover:text-danger cursor-pointer transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <RubberSegment
                    items={[
                      { value: 'flat', label: 'Flat ₹' },
                      { value: 'percent', label: '%' },
                    ]}
                    value={billDiscountType}
                    onChange={setBillDiscountType}
                    size="sm"
                    radius={8}
                    inset={2}
                    trackColor="#FFFFFF" // banned-ok: matches --surface token
                    thumbColor="#1B382B" // banned-ok: matches --accent token
                    textColor="#4B5563" // banned-ok: matches --text-muted token
                    activeTextColor="#FFFFFF" // banned-ok: matches --accent-fg token
                    className="border border-border shrink-0"
                  />

                  {billDiscountType === 'flat' ? (
                    <CurrencyInput
                      placeholder="e.g. 500"
                      value={billDiscountValue}
                      onChange={(e) => setBillDiscountValue(e.target.value)}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-mono text-text focus:outline-brand-sage text-right"
                    />
                  ) : (
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 5"
                      value={billDiscountValue}
                      onChange={(e) => setBillDiscountValue(e.target.value)}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-mono text-text focus:outline-brand-sage text-right"
                    />
                  )}
                </div>

                {/* Quick Presets */}
                <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                  <span className="text-[10px] text-muted">Quick:</span>
                  {(billDiscountType === 'flat' ? [100, 250, 500, 1000] : [2, 5, 10, 15]).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBillDiscountValue(val.toString())}
                      className={cn(
                        'text-[10px] px-2 py-0.5 rounded border border-border hover:bg-surface transition-colors cursor-pointer font-mono font-medium',
                        billDiscountValue === val.toString()
                          ? 'bg-accent text-accent-fg font-bold border-accent'
                          : 'bg-surface text-muted hover:text-text'
                      )}
                    >
                      {billDiscountType === 'flat' ? formatCurrency(val) : `${val}%`}
                    </button>
                  ))}
                </div>

                {billDiscountAmount > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-brand-sage font-medium pt-1 border-t border-border/40">
                    <span>Discount Applied:</span>
                    <span className="font-mono">-{formatCurrency(billDiscountAmount)}</span>
                  </div>
                )}
              </div>

              {/* Ledger Breakdown */}
              <div className="space-y-2 pt-2 border-t border-border text-xs">
                <div className="flex items-center justify-between text-muted">
                  <span>Gross Total (MRP):</span>
                  <span className="font-mono text-text">{formatCurrency(grossTotal)}</span>
                </div>

                {billDiscountAmount > 0 && (
                  <div className="flex items-center justify-between text-brand-sage font-medium">
                    <span>Discount Savings:</span>
                    <span className="font-mono">-{formatCurrency(billDiscountAmount)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between text-muted">
                  <span>Taxable Subtotal:</span>
                  <span className="font-mono text-text">{formatCurrency(netTaxableSubtotal)}</span>
                </div>

                <div className="flex items-center justify-between text-muted">
                  <span>CGST (Central Tax):</span>
                  <span className="font-mono text-text">{formatCurrency(cgstAmount)}</span>
                </div>

                <div className="flex items-center justify-between text-muted">
                  <span>SGST (State Tax):</span>
                  <span className="font-mono text-text">{formatCurrency(sgstAmount)}</span>
                </div>

                {roundOff !== 0 && (
                  <div className="flex items-center justify-between text-muted text-[11px]">
                    <span>Round-off:</span>
                    <span className="font-mono">{roundOff > 0 ? `+₹${roundOff}` : `-₹${Math.abs(roundOff)}`}</span>
                  </div>
                )}

                {settlementType !== 'full' && (
                  <div className="pt-2 border-t border-border/50 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted">Collected Now:</span>
                      <span className="font-mono font-semibold text-brand-sage">
                        {formatCurrency(effectiveCollectedAmount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-danger font-semibold">Balance Due (Credit):</span>
                      <span className="font-mono font-bold text-danger">
                        {formatCurrency(balanceDueAmount)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Total Payable Headline */}
              <div className="mt-auto space-y-4">
                <div className="p-4 rounded-xl border border-border bg-surface-subtle text-center space-y-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted block">
                    TOTAL AMOUNT PAYABLE
                  </span>
                  <div className="text-3xl sm:text-4xl font-extrabold font-mono text-text tracking-tight">
                    {formatCurrency(grandTotal)}
                  </div>
                  <span className="text-xs text-muted block">
                    {settlementType === 'full' && 'Includes CGST + SGST (GST Invoice Ready)'}
                    {settlementType === 'partial' && `Token of ${formatCurrency(effectiveCollectedAmount)} collected now`}
                    {settlementType === 'pending' && '100% Credit / Unpaid — Account Receivable'}
                  </span>
                </div>

                {/* Final Complete Sale & Print Action Slider */}
                <div className="space-y-2.5 pt-2">
                  <ResponsiveSlideCommit
                    label={
                      settlementType === 'full'
                        ? `Slide to bill ${formatCurrency(grandTotal)}`
                        : settlementType === 'partial'
                        ? `Slide to collect ${formatCurrency(effectiveCollectedAmount)}`
                        : `Slide for credit bill (${formatCurrency(grandTotal)})`
                    }
                    doneLabel="Bill Generated"
                    errorLabel="Billing failed"
                    onConfirm={handleCompleteSale}
                    onDone={handleSlideSaleDone}
                    onError={() => {}}
                    disabled={cart.length === 0}
                    trackColor="#1B382B" // banned-ok: matches --accent token
                    handleColor="#FFFFFF" // banned-ok: matches --accent-fg token
                    successColor="#2E7D5B" // banned-ok: matches --brand-sage token
                    dangerColor="#DC2626" // banned-ok: matches --danger token
                    height={52}
                    radius={26}
                    speed={50}
                    returnBounce={0.38}
                    landingDip={0.026}
                    holdMs={1200}
                  />

                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => setCurrentStep(2)}
                    disabled={placeSaleMutation.isPending}
                    className="w-full justify-center text-xs font-medium rounded-lg gap-2 cursor-pointer"
                  >
                    <ArrowLeft size={13} />
                    <span>Back to Customer Details</span>
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Serialized Unit Selector Modal */}
      {isUnitSelectorOpen && (
        <Modal
          isOpen={isUnitSelectorOpen}
          onClose={() => {
            setIsUnitSelectorOpen(false);
            setPendingProduct(null);
            setUnitModalSearch('');
          }}
          title={
            pendingProduct ? (
              <div className="flex items-center gap-2">
                <Package size={16} className="text-brand-sage" />
                <span>Select Serial Number for {pendingProduct.name}</span>
              </div>
            ) : (
              'Select Product Unit'
            )
          }
          size="lg"
        >
          {unitsLoading ? (
            <div className="py-12 text-center text-xs text-muted">
              Scanning serial inventory database...
            </div>
          ) : unusedUnits.length === 0 && usedUnits.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <AlertCircle size={24} className="text-danger mx-auto" />
              <p className="text-xs font-semibold text-text">No serial numbers available</p>
              <p className="text-[11px] text-muted max-w-sm mx-auto">
                Create unused serials for this product, or reuse a used serial from any product on a cash bill.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate(`/admin/${store?.code}/serials`)}
                className="text-xs font-medium rounded-md gap-1"
              >
                <Barcode size={12} />
                <span>Go to Serial Number</span>
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-muted">
                Unused serials must match this product. Used serials from any product work on a full cash bill even if this product has no stock.
              </p>

              <Input
                value={unitModalSearch}
                onChange={(e) => setUnitModalSearch(e.target.value)}
                placeholder="Type or scan last 4 digits of serial / IMEI..."
                className="font-mono text-xs"
              />

              <UnitPickerGroup
                title="Unused Serial Numbers"
                caption="This product. Any bill. Moves to used after sale."
                units={unusedUnits.filter((u) =>
                  !unitModalSearch.trim() ||
                  u.serial_number?.toLowerCase().includes(unitModalSearch.trim().toLowerCase())
                )}
                emptyText="No unused serial numbers match your search."
                onSelect={handleSelectUnit}
                cartUnitIds={cart.map((c) => c.unit_id)}
              />

              <UnitPickerGroup
                title="Used Serial Numbers"
                caption="Any product, even with zero stock. Cash only. Removed after use."
                units={usedUnits.filter((u) =>
                  !unitModalSearch.trim() ||
                  u.serial_number?.toLowerCase().includes(unitModalSearch.trim().toLowerCase())
                )}
                emptyText="No used serial numbers match your search."
                onSelect={handleSelectUnit}
                cartUnitIds={cart.map((c) => c.unit_id)}
                isUsed
              />
            </div>
          )}
        </Modal>
      )}

      {/* Reset Bill Hold-to-Confirm Modal */}
      <Modal
        isOpen={isResetModalOpen}
        onClose={() => {
          setResetTapHint(false);
          setIsResetModalOpen(false);
        }}
        title="Reset Active Bill"
        size="sm"
      >
        <div className="space-y-4 text-text min-w-0">
          <div className="p-3.5 rounded-xl border border-danger/20 bg-danger/5 flex items-start gap-3 text-xs">
            <AlertCircle size={18} className="text-danger shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-danger">Clear all {cart.length} {cart.length === 1 ? 'item' : 'items'} from this bill?</p>
              <p className="text-muted leading-relaxed">
                This will remove every added item, discount, and customer detail from the current counter bill.
              </p>
            </div>
          </div>

          {resetTapHint && (
            <p className="text-[11px] text-center font-medium text-danger">
              Press and hold &ldquo;Hold to clear&rdquo; to confirm resetting the bill.
            </p>
          )}

          <div className="pt-3 border-t border-border flex flex-wrap items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setResetTapHint(false);
                setIsResetModalOpen(false);
              }}
            >
              Cancel
            </Button>
            <HoldButton
              size="sm"
              radius={10}
              holdTime={1200}
              releaseTime={200}
              resetAfter={900}
              backgroundColor="#FEE2E2" // banned-ok: light danger tint
              fillColor="#DC2626" // banned-ok: matches --danger token
              textColor="#991B1B" // banned-ok: matches --brand-crimson-text token
              fillTextColor="#FFFFFF" // banned-ok: contrast on crimson fill
              icon={<RotateCcw size={14} />}
              doneIcon={<Check size={14} />}
              doneLabel="Cleared"
              onHold={() => setTimeout(performClearBill, 350)}
              onTap={() => setResetTapHint(true)}
            >
              Hold to clear
            </HoldButton>
          </div>
        </div>
      </Modal>

      {/* GST Tax Invoice Print Modal */}
      {completedInvoiceId && (
        <InvoicePrintModal
          isOpen={isReceiptOpen}
          onClose={() => {
            setIsReceiptOpen(false);
            setCompletedInvoiceId(null);
          }}
          invoiceDetail={invoiceDetail}
        />
      )}
    </div>
  );
}

function UnitPickerGroup({ title, caption, units, emptyText, onSelect, cartUnitIds = [], isUsed = false }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-text flex items-center gap-1.5">
          {title}
          <Badge variant={isUsed ? 'warning' : 'success'} className="text-[10px] font-mono">
            {units.length}
          </Badge>
        </span>
        <span className="text-[11px] text-muted">{caption}</span>
      </div>

      {units.length === 0 ? (
        <div className="p-3 rounded-lg border border-dashed border-border text-[11px] text-muted text-center">
          {emptyText}
        </div>
      ) : (
        <div className="divide-y divide-border border border-border rounded-lg overflow-hidden max-h-60 overflow-y-auto">
          {units.map((unit) => {
            const isAlreadyAdded = cartUnitIds.includes(unit.id);
            return (
              <div
                key={unit.id}
                className="p-3 flex items-center justify-between hover:bg-surface-subtle transition-colors text-xs"
              >
                <div>
                  <div className={cn('font-mono font-semibold', isUsed ? 'text-muted' : 'text-text')}>
                    {unit.serial_number}
                  </div>
                  {isUsed && unit.origin_product_name && (
                    <div className="text-[10px] text-muted">From: {unit.origin_product_name}</div>
                  )}
                  {unit.condition_grade && (
                    <div className="text-[10px] text-muted uppercase">Grade: {unit.condition_grade}</div>
                  )}
                </div>

                <Button
                  size="sm"
                  variant={isAlreadyAdded ? 'outline' : isUsed ? 'outline' : 'solid'}
                  disabled={isAlreadyAdded}
                  onClick={() => onSelect(unit)}
                  className="text-xs font-medium rounded-md gap-1"
                >
                  <Check size={12} />
                  <span>
                    {isAlreadyAdded ? 'Already Added' : isUsed ? 'Use on Cash Bill' : 'Select Unit'}
                  </span>
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
