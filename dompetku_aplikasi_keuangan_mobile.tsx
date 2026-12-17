import React, { useState, useEffect, useMemo } from 'react';
import {
  Home,
  BarChart3,
  Settings,
  Plus,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  Trash2,
  Edit3,
  X,
  Check,
  TrendingUp,
  TrendingDown,
  ShoppingBag,
  Utensils,
  Car,
  Receipt,
  Gamepad2,
  MoreHorizontal,
  CreditCard,
  Briefcase,
  Gift,
  Coins,
  PiggyBank,
  Tag,
  Cloud,
  Sparkles,
  RefreshCw,
  AlertCircle,
  Calendar,
  FileText
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  writeBatch
} from 'firebase/firestore';

// --- INISIALISASI FIREBASE ---
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// --- KONSTANTA & HELPER ---
const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

const COLOR_OPTIONS = [
  '#ef4444', '#f97316', '#f59e0b', '#10b981',
  '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6',
  '#ec4899', '#64748b'
];

const DEFAULT_EXPENSE_CATEGORIES = [
  { id: 'exp-hutang', name: 'Bayar Hutang', icon: 'CreditCard', color: '#ef4444', type: 'expense' },
  { id: 'exp-shopping', name: 'Shopping', icon: 'ShoppingBag', color: '#ec4899', type: 'expense' },
  { id: 'exp-food', name: 'Food', icon: 'Utensils', color: '#f97316', type: 'expense' },
  { id: 'exp-transport', name: 'Transport', icon: 'Car', color: '#3b82f6', type: 'expense' },
  { id: 'exp-tagihan', name: 'Tagihan & Utilitas', icon: 'Receipt', color: '#8b5cf6', type: 'expense' },
  { id: 'exp-hiburan', name: 'Hiburan', icon: 'Gamepad2', color: '#06b6d4', type: 'expense' },
  { id: 'exp-lainnya', name: 'Lainnya', icon: 'MoreHorizontal', color: '#64748b', type: 'expense' },
];

const DEFAULT_INCOME_CATEGORIES = [
  { id: 'inc-gaji', name: 'Gaji', icon: 'Briefcase', color: '#10b981', type: 'income' },
  { id: 'inc-bonus', name: 'Bonus', icon: 'Gift', color: '#f59e0b', type: 'income' },
  { id: 'inc-bisnis', name: 'Bisnis / Freelance', icon: 'Coins', color: '#06b6d4', type: 'income' },
  { id: 'inc-investasi', name: 'Investasi', icon: 'PiggyBank', color: '#6366f1', type: 'income' },
  { id: 'inc-lainnya', name: 'Lainnya', icon: 'MoreHorizontal', color: '#64748b', type: 'income' },
];

const ICON_MAP = {
  CreditCard, ShoppingBag, Utensils, Car, Receipt, Gamepad2,
  MoreHorizontal, Briefcase, Gift, Coins, PiggyBank, Tag, Wallet
};

const renderIcon = (iconName, className = 'w-5 h-5') => {
  const IconComp = ICON_MAP[iconName] || Tag;
  return <IconComp className={className} />;
};

const formatRupiah = (amount) => {
  const abs = Math.abs(Math.round(amount || 0));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return amount < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
};

const formatCompactRupiah = (value) => {
  const abs = Math.abs(value);
  if (abs >= 1000000) return `${(value / 1000000).toFixed(1).replace(/\.0$/, '')}jt`;
  if (abs >= 1000) return `${(value / 1000).toFixed(0)}rb`;
  return `${value}`;
};

const getMonthKey = (year, month) => `${year}-${String(month + 1).padStart(2, '0')}`;

const getTodayString = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const shiftMonth = (year, month, delta) => {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
};

export default function App() {
  // --- AUTH & DB STATE ---
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [syncError, setSyncError] = useState(null);

  // --- DATA STATE ---
  const [transactions, setTransactions] = useState([]);
  const [customCategories, setCustomCategories] = useState([]);

  // --- NAVIGATION & UI STATE ---
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth()); // 0-11
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'recap' | 'settings'
  const [txFilter, setTxFilter] = useState('all'); // 'all' | 'income' | 'expense'

  // --- MODAL STATE ---
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [txType, setTxType] = useState('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txCategoryId, setTxCategoryId] = useState('');
  const [txDate, setTxDate] = useState(getTodayString());
  const [txNote, setTxNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // --- DELETE & RESET CONFIRM MODAL STATE ---
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [toast, setToast] = useState(null);

  // --- CUSTOM CATEGORY FORM STATE ---
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState('expense');
  const [newCatColor, setNewCatColor] = useState(COLOR_OPTIONS[0]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 2800);
  };

  // --- 1. INISIALISASI FIREBASE AUTH ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('Auth error:', err);
        setSyncError('Gagal terhubung ke autentikasi cloud.');
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser) setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // --- 2. FETCH DATA DARI FIRESTORE ---
  useEffect(() => {
    if (!user) return;

    const txRef = collection(db, 'artifacts', appId, 'users', user.uid, 'transactions');
    const unsubTx = onSnapshot(
      txRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        // Sort terbaru di atas
        list.sort((a, b) => {
          if (b.date !== a.date) return (b.date || '').localeCompare(a.date || '');
          return (b.createdAt || 0) - (a.createdAt || 0);
        });
        setTransactions(list);
        setIsLoading(false);
        setSyncError(null);
      },
      (err) => {
        console.error('Tx snapshot error:', err);
        setSyncError('Gagal memuat transaksi dari cloud.');
        setIsLoading(false);
      }
    );

    const catRef = collection(db, 'artifacts', appId, 'users', user.uid, 'categories');
    const unsubCat = onSnapshot(
      catRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setCustomCategories(list);
      },
      (err) => {
        console.error('Cat snapshot error:', err);
      }
    );

    return () => {
      unsubTx();
      unsubCat();
    };
  }, [user]);

  // --- GABUNGKAN KATEGORI DEFAULT + KUSTOM ---
  const allCategories = useMemo(() => {
    return [
      ...DEFAULT_EXPENSE_CATEGORIES,
      ...DEFAULT_INCOME_CATEGORIES,
      ...customCategories
    ];
  }, [customCategories]);

  const expenseCategories = useMemo(
    () => allCategories.filter((c) => c.type === 'expense'),
    [allCategories]
  );

  const incomeCategories = useMemo(
    () => allCategories.filter((c) => c.type === 'income'),
    [allCategories]
  );

  const getCategoryById = (id) => {
    return (
      allCategories.find((c) => c.id === id) || {
        id: 'unknown',
        name: 'Lainnya',
        icon: 'MoreHorizontal',
        color: '#64748b',
        type: 'expense'
      }
    );
  };

  // --- PERHITUNGAN SALDO & ROLLOVER BULAN INI ---
  const selectedMonthKey = getMonthKey(selectedYear, selectedMonth);

  const monthStats = useMemo(() => {
    let carryOver = 0; // Sisa Bulan Lalu
    let incomeThisMonth = 0;
    let expenseThisMonth = 0;
    const monthTransactions = [];

    transactions.forEach((tx) => {
      if (!tx.date) return;
      const txMonthKey = tx.date.slice(0, 7); // YYYY-MM
      const amount = Number(tx.amount) || 0;

      if (txMonthKey < selectedMonthKey) {
        if (tx.type === 'income') carryOver += amount;
        else carryOver -= amount;
      } else if (txMonthKey === selectedMonthKey) {
        if (tx.type === 'income') incomeThisMonth += amount;
        else expenseThisMonth += amount;
        monthTransactions.push(tx);
      }
    });

    const totalAvailable = carryOver + incomeThisMonth;
    const endingBalance = totalAvailable - expenseThisMonth;
    const netGrowth = incomeThisMonth - expenseThisMonth;

    return {
      carryOver,
      incomeThisMonth,
      expenseThisMonth,
      totalAvailable,
      endingBalance,
      netGrowth,
      monthTransactions
    };
  }, [transactions, selectedMonthKey]);

  const filteredTransactions = useMemo(() => {
    if (txFilter === 'all') return monthStats.monthTransactions;
    return monthStats.monthTransactions.filter((t) => t.type === txFilter);
  }, [monthStats.monthTransactions, txFilter]);

  // --- DATA REKAP 6 BULAN TERAKHIR ---
  const recapData = useMemo(() => {
    const months = [];
    for (let i = -5; i <= 0; i++) {
      const { year, month } = shiftMonth(selectedYear, selectedMonth, i);
      const key = getMonthKey(year, month);
      months.push({
        key,
        year,
        month,
        label: `${SHORT_MONTHS[month]}`,
        fullLabel: `${MONTH_NAMES[month]} ${year}`,
        income: 0,
        expense: 0
      });
    }

    // Hitung saldo kumulatif sebelum 6 bulan tersebut
    const earliestKey = months[0].key;
    let runningBalance = 0;

    transactions.forEach((tx) => {
      if (!tx.date) return;
      const txKey = tx.date.slice(0, 7);
      const amount = Number(tx.amount) || 0;
      if (txKey < earliestKey) {
        runningBalance += tx.type === 'income' ? amount : -amount;
      } else {
        const target = months.find((m) => m.key === txKey);
        if (target) {
          if (tx.type === 'income') target.income += amount;
          else target.expense += amount;
        }
      }
    });

    return months.map((m) => {
      const carryOver = runningBalance;
      const net = m.income - m.expense;
      runningBalance = carryOver + net;
      return {
        ...m,
        carryOver,
        net,
        endingBalance: runningBalance
      };
    });
  }, [transactions, selectedYear, selectedMonth]);

  // --- BREAKDOWN PENGELUARAN PER KATEGORI ---
  const expenseByCategory = useMemo(() => {
    const map = {};
    monthStats.monthTransactions
      .filter((t) => t.type === 'expense')
      .forEach((tx) => {
        const catId = tx.categoryId || 'exp-lainnya';
        map[catId] = (map[catId] || 0) + (Number(tx.amount) || 0);
      });

    return Object.entries(map)
      .map(([catId, amount]) => {
        const cat = getCategoryById(catId);
        const percent = monthStats.expenseThisMonth > 0
          ? Math.round((amount / monthStats.expenseThisMonth) * 100)
          : 0;
        return {
          id: catId,
          name: cat.name,
          color: cat.color,
          icon: cat.icon,
          amount,
          percent
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [monthStats.monthTransactions, monthStats.expenseThisMonth, allCategories]);

  // --- HANDLER NAVIGASI BULAN ---
  const handlePrevMonth = () => {
    const prev = shiftMonth(selectedYear, selectedMonth, -1);
    setSelectedYear(prev.year);
    setSelectedMonth(prev.month);
  };

  const handleNextMonth = () => {
    const next = shiftMonth(selectedYear, selectedMonth, 1);
    setSelectedYear(next.year);
    setSelectedMonth(next.month);
  };

  // --- HANDLER MODAL TRANSAKSI ---
  const openAddModal = (defaultType = 'expense') => {
    setEditingTx(null);
    setTxType(defaultType);
    setTxAmount('');
    const cats = defaultType === 'expense' ? expenseCategories : incomeCategories;
    setTxCategoryId(cats[0]?.id || '');

    // Default tanggal: hari ini jika di bulan yang sama, atau tanggal 1 di bulan yang sedang dilihat
    const todayKey = getMonthKey(now.getFullYear(), now.getMonth());
    if (selectedMonthKey === todayKey) {
      setTxDate(getTodayString());
    } else {
      setTxDate(`${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-01`);
    }
    setTxNote('');
    setIsModalOpen(true);
  };

  const openEditModal = (tx) => {
    setEditingTx(tx);
    setTxType(tx.type);
    setTxAmount(String(tx.amount).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
    setTxCategoryId(tx.categoryId);
    setTxDate(tx.date);
    setTxNote(tx.note || '');
    setIsModalOpen(true);
  };

  const handleAmountChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D/g, '');
    if (!digitsOnly) {
      setTxAmount('');
      return;
    }
    const formatted = digitsOnly.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    setTxAmount(formatted);
  };

  const handleSaveTransaction = async (e) => {
    e.preventDefault();
    if (!user) return;
    const numericAmount = parseInt(txAmount.replace(/\D/g, ''), 10);
    if (!numericAmount || numericAmount <= 0) {
      showToast('Masukkan nominal yang valid', 'error');
      return;
    }
    if (!txCategoryId) {
      showToast('Pilih kategori terlebih dahulu', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        type: txType,
        amount: numericAmount,
        categoryId: txCategoryId,
        date: txDate,
        note: txNote.trim(),
        updatedAt: Date.now()
      };

      if (editingTx) {
        const ref = doc(db, 'artifacts', appId, 'users', user.uid, 'transactions', editingTx.id);
        await updateDoc(ref, payload);
        showToast('Transaksi berhasil diperbarui');
      } else {
        const ref = collection(db, 'artifacts', appId, 'users', user.uid, 'transactions');
        await addDoc(ref, { ...payload, createdAt: Date.now() });
        showToast(txType === 'income' ? 'Pemasukan tersimpan!' : 'Pengeluaran tersimpan!');
      }
      setIsModalOpen(false);
    } catch (err) {
      console.error('Save error:', err);
      showToast('Gagal menyimpan transaksi', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDeleteTransaction = async () => {
    if (!user || !deleteTarget) return;
    try {
      const ref = doc(db, 'artifacts', appId, 'users', user.uid, 'transactions', deleteTarget.id);
      await deleteDoc(ref);
      showToast('Transaksi dihapus');
      setDeleteTarget(null);
    } catch (err) {
      console.error('Delete error:', err);
      showToast('Gagal menghapus transaksi', 'error');
    }
  };

  // --- HANDLER KATEGORI KUSTOM ---
  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!user || !newCatName.trim()) return;
    try {
      const ref = collection(db, 'artifacts', appId, 'users', user.uid, 'categories');
      await addDoc(ref, {
        name: newCatName.trim(),
        type: newCatType,
        color: newCatColor,
        icon: 'Tag',
        createdAt: Date.now()
      });
      setNewCatName('');
      showToast('Kategori baru ditambahkan');
    } catch (err) {
      console.error('Add category error:', err);
      showToast('Gagal menambah kategori', 'error');
    }
  };

  const handleDeleteCategory = async (catId) => {
    if (!user) return;
    try {
      const ref = doc(db, 'artifacts', appId, 'users', user.uid, 'categories', catId);
      await deleteDoc(ref);
      showToast('Kategori dihapus');
    } catch (err) {
      console.error('Delete category error:', err);
    }
  };

  // --- DATA DEMO (OPSIONAL) ---
  const handleLoadDemoData = async () => {
    if (!user) return;
    try {
      const batch = writeBatch(db);
      const txCol = collection(db, 'artifacts', appId, 'users', user.uid, 'transactions');

      const m0 = shiftMonth(selectedYear, selectedMonth, -2);
      const m1 = shiftMonth(selectedYear, selectedMonth, -1);
      const m2 = { year: selectedYear, month: selectedMonth };

      const fmt = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

      const demos = [
        // 2 bulan lalu
        { type: 'income', amount: 5000000, categoryId: 'inc-gaji', date: fmt(m0.year, m0.month, 1), note: 'Gaji Bulanan' },
        { type: 'expense', amount: 1200000, categoryId: 'exp-food', date: fmt(m0.year, m0.month, 10), note: 'Makan & Belanja Dapur' },
        { type: 'expense', amount: 800000, categoryId: 'exp-hutang', date: fmt(m0.year, m0.month, 15), note: 'Cicilan Motor' },
        { type: 'expense', amount: 500000, categoryId: 'exp-tagihan', date: fmt(m0.year, m0.month, 20), note: 'Listrik & Internet' },
        // Bulan lalu
        { type: 'income', amount: 5000000, categoryId: 'inc-gaji', date: fmt(m1.year, m1.month, 1), note: 'Gaji Bulanan' },
        { type: 'income', amount: 750000, categoryId: 'inc-bisnis', date: fmt(m1.year, m1.month, 12), note: 'Proyek Freelance' },
        { type: 'expense', amount: 1350000, categoryId: 'exp-food', date: fmt(m1.year, m1.month, 8), note: 'Kebutuhan Makan' },
        { type: 'expense', amount: 800000, categoryId: 'exp-hutang', date: fmt(m1.year, m1.month, 15), note: 'Cicilan Motor' },
        { type: 'expense', amount: 650000, categoryId: 'exp-shopping', date: fmt(m1.year, m1.month, 22), note: 'Beli Sepatu & Kaos' },
        // Bulan ini
        { type: 'income', amount: 3000000, categoryId: 'inc-gaji', date: fmt(m2.year, m2.month, 1), note: 'Pemasukan Utama' },
        { type: 'expense', amount: 450000, categoryId: 'exp-food', date: fmt(m2.year, m2.month, 3), note: 'Makan Mingguan' },
        { type: 'expense', amount: 300000, categoryId: 'exp-transport', date: fmt(m2.year, m2.month, 5), note: 'Bensin & Ojek Online' },
        { type: 'expense', amount: 500000, categoryId: 'exp-hutang', date: fmt(m2.year, m2.month, 10), note: 'Bayar Hutang Teman' },
      ];

      demos.forEach((d) => {
        const newRef = doc(txCol);
        batch.set(newRef, { ...d, createdAt: Date.now() });
      });

      await batch.commit();
      showToast('Data contoh berhasil dimuat!');
      setActiveTab('home');
    } catch (err) {
      console.error('Demo load error:', err);
      showToast('Gagal memuat data contoh', 'error');
    }
  };

  const handleResetAllData = async () => {
    if (!user) return;
    try {
      const batch = writeBatch(db);
      transactions.forEach((tx) => {
        const ref = doc(db, 'artifacts', appId, 'users', user.uid, 'transactions', tx.id);
        batch.delete(ref);
      });
      await batch.commit();
      setShowResetConfirm(false);
      showToast('Semua data transaksi berhasil direset');
    } catch (err) {
      console.error('Reset error:', err);
      showToast('Gagal mereset data', 'error');
    }
  };

  // --- UI RENDER ---
  return (
    <div className="min-h-screen bg-slate-100 flex justify-center font-sans text-slate-900">
      {/* Mobile Shell Container */}
      <div className="w-full max-w-md bg-slate-50 min-h-screen shadow-2xl relative flex flex-col overflow-x-hidden">

        {/* Toast Notification */}
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[90%] max-w-sm">
            <div className={`px-4 py-3 rounded-2xl shadow-lg flex items-center gap-2.5 text-sm font-medium text-white transition-all ${
              toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
            }`}>
              {toast.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
              <span>{toast.message}</span>
            </div>
          </div>
        )}

        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-100 px-4 pt-4 pb-3">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-sm">
                <Wallet className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-base font-bold leading-tight text-slate-900">DompetKu</h1>
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Cloud className="w-3 h-3 text-emerald-500" />
                  {syncError ? 'Gangguan koneksi' : 'Tersinkronisasi otomatis'}
                </p>
              </div>
            </div>

            {activeTab === 'home' && (
              <button
                onClick={() => openAddModal('income')}
                className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-full transition"
              >
                + Pemasukan
              </button>
            )}
          </div>

          {/* Month Selector */}
          <div className="flex items-center justify-between bg-slate-100/80 rounded-2xl p-1.5">
            <button
              onClick={handlePrevMonth}
              className="p-2 rounded-xl hover:bg-white hover:shadow-sm transition text-slate-600 active:scale-95"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="text-center">
              <span className="text-sm font-bold text-slate-800">
                {MONTH_NAMES[selectedMonth]} {selectedYear}
              </span>
            </div>
            <button
              onClick={handleNextMonth}
              className="p-2 rounded-xl hover:bg-white hover:shadow-sm transition text-slate-600 active:scale-95"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 px-4 pt-4 pb-28 overflow-y-auto">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <RefreshCw className="w-8 h-8 animate-spin mb-3 text-emerald-500" />
              <p className="text-sm font-medium">Memuat data keuangan...</p>
            </div>
          ) : (
            <>
              {/* ========== TAB: BERANDA (HOME) ========== */}
              {activeTab === 'home' && (
                <div className="space-y-5">
                  {/* Hero Balance Card */}
                  <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white rounded-3xl p-5 shadow-xl relative overflow-hidden">
                    <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-emerald-500/20 blur-2xl pointer-events-none" />
                    <div className="relative z-10">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-slate-300">Saldo Akhir Bulan Ini</span>
                        <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                          monthStats.netGrowth >= 0
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}>
                          {monthStats.netGrowth >= 0 ? (
                            <TrendingUp className="w-3 h-3" />
                          ) : (
                            <TrendingDown className="w-3 h-3" />
                          )}
                          {monthStats.netGrowth >= 0 ? '+' : ''}
                          {formatCompactRupiah(monthStats.netGrowth)}
                        </span>
                      </div>

                      <div className="text-3xl font-extrabold tracking-tight mb-5">
                        {formatRupiah(monthStats.endingBalance)}
                      </div>

                      {/* Mini Summary Row */}
                      <div className="grid grid-cols-2 gap-3 mb-4">
                        <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-3">
                          <div className="flex items-center gap-1.5 text-emerald-300 text-[11px] font-medium mb-1">
                            <ArrowDownRight className="w-3.5 h-3.5" />
                            Pemasukan
                          </div>
                          <div className="text-sm font-bold truncate">
                            {formatRupiah(monthStats.incomeThisMonth)}
                          </div>
                        </div>
                        <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-3">
                          <div className="flex items-center gap-1.5 text-rose-300 text-[11px] font-medium mb-1">
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            Pengeluaran
                          </div>
                          <div className="text-sm font-bold truncate">
                            {formatRupiah(monthStats.expenseThisMonth)}
                          </div>
                        </div>
                      </div>

                      {/* Rollover Calculation Breakdown */}
                      <div className="bg-black/25 rounded-2xl p-3 text-[11px] text-slate-300 space-y-1">
                        <div className="flex justify-between">
                          <span>Sisa Bulan Lalu (Carry-over)</span>
                          <span className="font-semibold text-white">{formatRupiah(monthStats.carryOver)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>+ Pemasukan {MONTH_NAMES[selectedMonth]}</span>
                          <span className="font-semibold text-emerald-300">{formatRupiah(monthStats.incomeThisMonth)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>- Pengeluaran {MONTH_NAMES[selectedMonth]}</span>
                          <span className="font-semibold text-rose-300">{formatRupiah(monthStats.expenseThisMonth)}</span>
                        </div>
                        <div className="border-t border-white/10 pt-1 flex justify-between font-bold text-white">
                          <span>= Saldo Akhir</span>
                          <span>{formatRupiah(monthStats.endingBalance)}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Transactions Section */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-sm font-bold text-slate-800">
                        Transaksi {MONTH_NAMES[selectedMonth]}
                      </h2>
                      <span className="text-xs text-slate-500">
                        {filteredTransactions.length} catatan
                      </span>
                    </div>

                    {/* Filter Pills */}
                    <div className="flex gap-2 mb-3">
                      {[
                        { id: 'all', label: 'Semua' },
                        { id: 'income', label: 'Pemasukan' },
                        { id: 'expense', label: 'Pengeluaran' }
                      ].map((pill) => (
                        <button
                          key={pill.id}
                          onClick={() => setTxFilter(pill.id)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                            txFilter === pill.id
                              ? 'bg-slate-900 text-white shadow-sm'
                              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>

                    {/* Empty State */}
                    {filteredTransactions.length === 0 ? (
                      <div className="bg-white rounded-3xl p-8 text-center border border-slate-100 shadow-sm">
                        <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                          <Wallet className="w-7 h-7" />
                        </div>
                        <h3 className="text-sm font-bold text-slate-800 mb-1">
                          Belum ada transaksi bulan ini
                        </h3>
                        <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                          Tekan tombol <strong>+</strong> di bawah untuk mencatat pemasukan pertamamu (misal Rp 3.000.000) atau pengeluaran harian.
                        </p>
                        <button
                          onClick={() => openAddModal('income')}
                          className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-sm transition"
                        >
                          <Plus className="w-4 h-4" />
                          Tambah Transaksi Pertama
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {filteredTransactions.map((tx) => {
                          const cat = getCategoryById(tx.categoryId);
                          const isIncome = tx.type === 'income';
                          const dayNum = tx.date ? tx.date.slice(8, 10) : '';
                          return (
                            <div
                              key={tx.id}
                              className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-100 flex items-center gap-3 hover:border-slate-200 transition"
                            >
                              <div
                                className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-sm"
                                style={{ backgroundColor: cat.color }}
                              >
                                {renderIcon(cat.icon, 'w-5 h-5')}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-bold text-slate-800 truncate">
                                  {cat.name}
                                </div>
                                <div className="text-xs text-slate-500 truncate">
                                  {tx.note || (isIncome ? 'Pemasukan' : 'Pengeluaran')} • {dayNum} {SHORT_MONTHS[selectedMonth]}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className={`text-sm font-bold ${isIncome ? 'text-emerald-600' : 'text-rose-600'}`}>
                                  {isIncome ? '+' : '-'}{formatRupiah(tx.amount)}
                                </div>
                                <div className="flex items-center justify-end gap-1 mt-1">
                                  <button
                                    onClick={() => openEditModal(tx)}
                                    className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                                    aria-label="Edit"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => setDeleteTarget(tx)}
                                    className="p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                                    aria-label="Hapus"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ========== TAB: REKAP (ANALYTICS) ========== */}
              {activeTab === 'recap' && (
                <div className="space-y-5">
                  {/* Chart 1: Pemasukan vs Pengeluaran 6 Bulan */}
                  <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100">
                    <h2 className="text-sm font-bold text-slate-800 mb-1">
                      Arus Kas 6 Bulan Terakhir
                    </h2>
                    <p className="text-xs text-slate-500 mb-4">
                      Perbandingan pemasukan dan pengeluaran per bulan
                    </p>
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={recapData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                          <YAxis tickFormatter={formatCompactRupiah} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                          <Tooltip
                            formatter={(val) => formatRupiah(val)}
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px rgba(0,0,0,0.1)', fontSize: '12px' }}
                          />
                          <Bar dataKey="income" name="Pemasukan" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={18} />
                          <Bar dataKey="expense" name="Pengeluaran" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={18} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Chart 2: Pertumbuhan Saldo Kumulatif */}
                  <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100">
                    <h2 className="text-sm font-bold text-slate-800 mb-1">
                      Pertumbuhan Total Saldo
                    </h2>
                    <p className="text-xs text-slate-500 mb-4">
                      Akumulasi sisa uang (rollover) dari bulan ke bulan
                    </p>
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={recapData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                          <defs>
                            <linearGradient id="saldoGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                              <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                          <YAxis tickFormatter={formatCompactRupiah} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                          <Tooltip
                            formatter={(val) => formatRupiah(val)}
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px rgba(0,0,0,0.1)', fontSize: '12px' }}
                          />
                          <Area type="monotone" dataKey="endingBalance" name="Saldo Akhir" stroke="#059669" strokeWidth={2.5} fill="url(#saldoGrad)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Chart 3: Breakdown Pengeluaran per Kategori */}
                  <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100">
                    <h2 className="text-sm font-bold text-slate-800 mb-1">
                      Pengeluaran {MONTH_NAMES[selectedMonth]}
                    </h2>
                    <p className="text-xs text-slate-500 mb-4">
                      Distribusi berdasarkan kategori
                    </p>
                    {expenseByCategory.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-6">
                        Belum ada pengeluaran di bulan ini
                      </p>
                    ) : (
                      <>
                        <div className="h-44 w-full mb-4">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={expenseByCategory}
                                dataKey="amount"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={48}
                                outerRadius={72}
                                paddingAngle={3}
                              >
                                {expenseByCategory.map((entry) => (
                                  <Cell key={entry.id} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip formatter={(val) => formatRupiah(val)} />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="space-y-2.5">
                          {expenseByCategory.map((item) => (
                            <div key={item.id} className="flex items-center gap-3">
                              <div
                                className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
                                style={{ backgroundColor: item.color }}
                              >
                                {renderIcon(item.icon, 'w-4 h-4')}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex justify-between text-xs font-semibold text-slate-800 mb-1">
                                  <span className="truncate">{item.name}</span>
                                  <span>{formatRupiah(item.amount)}</span>
                                </div>
                                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full rounded-full"
                                    style={{ width: `${item.percent}%`, backgroundColor: item.color }}
                                  />
                                </div>
                              </div>
                              <span className="text-[11px] font-bold text-slate-500 w-9 text-right">
                                {item.percent}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Riwayat Bulanan */}
                  <div className="space-y-2.5">
                    <h2 className="text-sm font-bold text-slate-800 px-1">
                      Riwayat Progres Bulanan
                    </h2>
                    {[...recapData].reverse().map((m) => (
                      <div key={m.key} className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-100">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-bold text-slate-800">{m.fullLabel}</span>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                            m.net >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}>
                            {m.net >= 0 ? '+' : ''}{formatRupiah(m.net)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-y-1 text-[11px] text-slate-500">
                          <span>Sisa Awal: <strong className="text-slate-700">{formatRupiah(m.carryOver)}</strong></span>
                          <span className="text-right">Saldo Akhir: <strong className="text-slate-900">{formatRupiah(m.endingBalance)}</strong></span>
                          <span>Masuk: <strong className="text-emerald-600">{formatRupiah(m.income)}</strong></span>
                          <span className="text-right">Keluar: <strong className="text-rose-600">{formatRupiah(m.expense)}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ========== TAB: PENGATURAN & KATEGORI ========== */}
              {activeTab === 'settings' && (
                <div className="space-y-5">
                  {/* Status Sinkronisasi */}
                  <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <Cloud className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-slate-800">Database Cloud Aktif</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        ID: {user?.uid || '-'}
                      </div>
                    </div>
                  </div>

                  {/* Form Tambah Kategori Kustom */}
                  <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100">
                    <h2 className="text-sm font-bold text-slate-800 mb-3">Tambah Kategori Baru</h2>
                    <form onSubmit={handleAddCategory} className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setNewCatType('expense')}
                          className={`py-2 rounded-xl text-xs font-semibold border transition ${
                            newCatType === 'expense'
                              ? 'bg-rose-50 border-rose-200 text-rose-700'
                              : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}
                        >
                          Pengeluaran
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewCatType('income')}
                          className={`py-2 rounded-xl text-xs font-semibold border transition ${
                            newCatType === 'income'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}
                        >
                          Pemasukan
                        </button>
                      </div>

                      <input
                        type="text"
                        placeholder="Nama kategori (misal: Kopi, Gym)"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />

                      <div>
                        <span className="text-[11px] font-medium text-slate-500 block mb-2">Pilih Warna</span>
                        <div className="flex flex-wrap gap-2">
                          {COLOR_OPTIONS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setNewCatColor(c)}
                              className={`w-7 h-7 rounded-full transition ${
                                newCatColor === c ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : ''
                              }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                      >
                        Simpan Kategori
                      </button>
                    </form>
                  </div>

                  {/* Daftar Kategori Kustom */}
                  {customCategories.length > 0 && (
                    <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100">
                      <h2 className="text-sm font-bold text-slate-800 mb-3">Kategori Buatan Kamu</h2>
                      <div className="space-y-2">
                        {customCategories.map((cat) => (
                          <div key={cat.id} className="flex items-center justify-between p-2 rounded-xl bg-slate-50">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
                                style={{ backgroundColor: cat.color }}
                              >
                                <Tag className="w-3.5 h-3.5" />
                              </span>
                              <div>
                                <div className="text-xs font-bold text-slate-800">{cat.name}</div>
                                <div className="text-[10px] text-slate-500">
                                  {cat.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}
                                </div>
                              </div>
                            </div>
                            <button
                              onClick={() => handleDeleteCategory(cat.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Aksi Data */}
                  <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 space-y-2.5">
                    <h2 className="text-sm font-bold text-slate-800 mb-1">Kelola Data</h2>
                    <button
                      onClick={handleLoadDemoData}
                      className="w-full py-2.5 px-4 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center gap-2 transition"
                    >
                      <Sparkles className="w-4 h-4" />
                      Muat Data Contoh (Demo)
                    </button>
                    <button
                      onClick={() => setShowResetConfirm(true)}
                      className="w-full py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center justify-center gap-2 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                      Reset Semua Transaksi
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </main>

        {/* Bottom Navigation Bar */}
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white/95 backdrop-blur-md border-t border-slate-200 px-6 py-2.5 flex items-center justify-between z-30">
          <button
            onClick={() => setActiveTab('home')}
            className={`flex flex-col items-center gap-1 transition ${
              activeTab === 'home' ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-bold">Beranda</span>
          </button>

          {/* Center Floating Action Button */}
          <button
            onClick={() => openAddModal('expense')}
            className="-mt-7 w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/30 flex items-center justify-center hover:scale-105 active:scale-95 transition"
            aria-label="Tambah Transaksi"
          >
            <Plus className="w-7 h-7" />
          </button>

          <button
            onClick={() => setActiveTab('recap')}
            className={`flex flex-col items-center gap-1 transition ${
              activeTab === 'recap' ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            <span className="text-[10px] font-bold">Rekap</span>
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className={`flex flex-col items-center gap-1 transition ${
              activeTab === 'settings' ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Settings className="w-5 h-5" />
            <span className="text-[10px] font-bold">Kategori</span>
          </button>
        </nav>

        {/* Bottom-Sheet Modal Tambah / Edit Transaksi */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs">
            <div className="w-full max-w-md bg-white rounded-t-3xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto animate-in slide-in-from-bottom duration-200">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-900">
                  {editingTx ? 'Edit Transaksi' : 'Tambah Transaksi'}
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveTransaction} className="space-y-4">
                {/* Switch Tipe */}
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      setTxType('expense');
                      setTxCategoryId(expenseCategories[0]?.id || '');
                    }}
                    className={`py-2.5 rounded-xl text-xs font-bold transition ${
                      txType === 'expense'
                        ? 'bg-rose-500 text-white shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Pengeluaran
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTxType('income');
                      setTxCategoryId(incomeCategories[0]?.id || '');
                    }}
                    className={`py-2.5 rounded-xl text-xs font-bold transition ${
                      txType === 'income'
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Pemasukan
                  </button>
                </div>

                {/* Nominal Input */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 block mb-1.5">
                    Nominal (Rp)
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={txAmount}
                      onChange={handleAmountChange}
                      placeholder="3.000.000"
                      className="w-full pl-12 pr-4 py-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-2xl font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                  </div>
                </div>

                {/* Kategori Grid */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 block mb-2">
                    Pilih Kategori
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(txType === 'expense' ? expenseCategories : incomeCategories).map((cat) => {
                      const active = txCategoryId === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setTxCategoryId(cat.id)}
                          className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition ${
                            active
                              ? 'border-slate-900 bg-slate-900/5 ring-1 ring-slate-900'
                              : 'border-slate-100 bg-slate-50 hover:bg-slate-100'
                          }`}
                        >
                          <div
                            className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
                            style={{ backgroundColor: cat.color }}
                          >
                            {renderIcon(cat.icon, 'w-4 h-4')}
                          </div>
                          <span className="text-[10px] font-semibold text-slate-700 text-center leading-tight line-clamp-1">
                            {cat.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Tanggal & Catatan */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-500 flex items-center gap-1 mb-1.5">
                      <Calendar className="w-3.5 h-3.5" /> Tanggal
                    </label>
                    <input
                      type="date"
                      value={txDate}
                      onChange={(e) => setTxDate(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500 flex items-center gap-1 mb-1.5">
                      <FileText className="w-3.5 h-3.5" /> Catatan
                    </label>
                    <input
                      type="text"
                      value={txNote}
                      onChange={(e) => setTxNote(e.target.value)}
                      placeholder="Opsional..."
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSaving}
                  className={`w-full py-3.5 rounded-2xl text-white text-sm font-bold shadow-lg transition disabled:opacity-60 ${
                    txType === 'income'
                      ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/25'
                      : 'bg-rose-600 hover:bg-rose-700 shadow-rose-500/25'
                  }`}
                >
                  {isSaving ? 'Menyimpan...' : editingTx ? 'Simpan Perubahan' : 'Simpan Transaksi'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Modal Konfirmasi Hapus Transaksi */}
        {deleteTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-xs bg-white rounded-3xl p-5 shadow-2xl text-center">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 mb-1">Hapus Transaksi?</h3>
              <p className="text-xs text-slate-500 mb-4">
                Data {formatRupiah(deleteTarget.amount)} akan dihapus permanen.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setDeleteTarget(null)}
                  className="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                >
                  Batal
                </button>
                <button
                  onClick={confirmDeleteTransaction}
                  className="py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
                >
                  Hapus
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Konfirmasi Reset Data */}
        {showResetConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-xs bg-white rounded-3xl p-5 shadow-2xl text-center">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 mb-1">Reset Semua Data?</h3>
              <p className="text-xs text-slate-500 mb-4">
                Seluruh riwayat pemasukan dan pengeluaran kamu akan dihapus permanen dari cloud.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setShowResetConfirm(false)}
                  className="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                >
                  Batal
                </button>
                <button
                  onClick={handleResetAllData}
                  className="py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
                >
                  Ya, Reset
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}