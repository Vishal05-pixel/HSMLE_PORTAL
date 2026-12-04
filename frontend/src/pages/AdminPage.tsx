import React, { useState, useEffect } from 'react';
import { 
  Lock, LogOut, Download, Search, CheckCircle2, 
  AlertCircle, RefreshCw, Package, Inbox, Phone, 
  MessageCircle, Mail, X, DatabaseBackup 
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, buildApiUrl } from '../services/api';
import { Enquiry, Product } from '../types';

const formatNotificationChannel = (channel: string) => {
  if (channel === 'whatsapp') return 'WhatsApp';
  if (channel === 'sms') return 'SMS';
  if (channel === 'email') return 'Email';
  return channel;
};

const formatNotificationStatus = (notif: any) => {
  if (notif.status === 'mocked') return 'Mocked (Simulated)';
  if (notif.status === 'accepted') return 'Accepted by Meta';
  if (notif.status === 'read') return 'Read';
  if (notif.status === 'not_opted_in') return 'Not Opted In';
  if (notif.status === 'awaiting_credentials') {
    return notif.channel === 'whatsapp'
      ? 'Auto API Off · Click-to-Chat Available'
      : 'Awaiting Credentials';
  }

  return (notif.status || 'unknown')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter: string) => letter.toUpperCase());
};

const getNotificationStatusClasses = (notif: any) => {
  switch (notif.status) {
    case 'delivered':
    case 'sent':
      return 'bg-emerald-100 text-emerald-800 border border-emerald-300';
    case 'read':
      return 'bg-teal-100 text-teal-800 border border-teal-300';
    case 'accepted':
      return 'bg-blue-100 text-blue-800 border border-blue-300';
    case 'mocked':
      return 'bg-purple-100 text-purple-800 border border-purple-300';
    case 'failed':
      return 'bg-red-100 text-red-800 border border-red-300';
    case 'awaiting_credentials':
      return notif.channel === 'sms'
        ? 'bg-amber-100 text-amber-800 border border-amber-200'
        : 'bg-slate-100 text-slate-700 border border-slate-300';
    case 'not_opted_in':
      return 'bg-slate-100 text-slate-600 border border-slate-300';
    default:
      return 'bg-slate-100 text-slate-700 border border-slate-200';
  }
};

const getNotificationConfigurationMessage = (notif: any) => {
  if (notif.status !== 'awaiting_credentials') return null;
  if (notif.error) return notif.error;
  if (notif.channel === 'whatsapp') {
    return 'Automatic WhatsApp API notifications are not configured. Manual Click-to-Chat (wa.me) remains available in the portal.';
  }
  if (notif.channel === 'sms') {
    return 'SMS automation requires provider credentials before it can send messages.';
  }
  return `${formatNotificationChannel(notif.channel)} automation requires configuration before it can send notifications.`;
};

const getNotificationConfigurationWarnings = (notifications: any[]) => {
  return notifications.reduce<{ channel: string; message: string }[]>((warnings, notif) => {
    // Keep WhatsApp's longer Click-to-Chat explanation with its row; the header stays compact.
    if (notif.channel === 'whatsapp') return warnings;
    const message = getNotificationConfigurationMessage(notif);
    if (message && !warnings.some((warning) => warning.channel === notif.channel)) {
      warnings.push({ channel: notif.channel, message });
    }
    return warnings;
  }, []);
};

const buildProposalEmailDraft = (enquiry: any) => {
  const requestedItems = (enquiry.items || [])
    .map((item: any) => `• ${item.product_name}${item.quantity > 1 ? ` (Qty: ${item.quantity})` : ''}`)
    .join('\n');

  return {
    to: String(enquiry.email || '').trim(),
    subject: `HSMLE INDIA Quotation Proposal - Ref: ${enquiry.rfq_number}`,
    body: [
      `Hello ${enquiry.customer_name || 'Customer'},`,
      '',
      'Thank you for your quotation enquiry with HSMLE INDIA Corporation.',
      `Enquiry Reference: ${enquiry.rfq_number}`,
      requestedItems ? `Requested equipment:\n${requestedItems}` : '',
      '',
      'Our sales team will share the formal technical and commercial proposal shortly.',
      '',
      'Regards,',
      'HSMLE INDIA Corporation',
    ].filter(Boolean).join('\n'),
  };
};

export const AdminPage: React.FC = () => {
  const { user, token, login, logout, isAuthenticated } = useAuth();

  // Login Form State
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Admin Dashboard State
  const [activeTab, setActiveTab] = useState<'leads' | 'products'>('leads');
  const [stats, setStats] = useState<any>(null);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [totalEnquiries, setTotalEnquiries] = useState(0);
  const [selectedEnquiry, setSelectedEnquiry] = useState<any | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [backupStatusMessage, setBackupStatusMessage] = useState<string | null>(null);
  const [retryingEmailKey, setRetryingEmailKey] = useState<string | null>(null);
  const [retryingSmsKey, setRetryingSmsKey] = useState<string | null>(null);
  const [retryingWhatsAppKey, setRetryingWhatsAppKey] = useState<string | null>(null);
  const [retryStatusMessage, setRetryStatusMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const [enquiryFilterStatus, setEnquiryFilterStatus] = useState('All');
  const [enquirySearch, setEnquirySearch] = useState('');
  const [loadingData, setLoadingData] = useState(false);

  // Product Management State
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [totalProducts, setTotalProducts] = useState(0);
  const [productPage] = useState(1);

  // Edit lead drawer state
  const [editStatus, setEditStatus] = useState('');
  const [editPriority, setEditPriority] = useState('');
  const [editAssigned, setEditAssigned] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [updatingLead, setUpdatingLead] = useState(false);

  // Handle Login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const res = await api.adminLogin(username, password);
      login(res.token, {
        username: res.username,
        full_name: res.full_name,
        role: res.role,
      });
    } catch (err: any) {
      setLoginError(err.message || 'Login failed. Please check credentials.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Load Dashboard Stats & Leads
  const loadDashboardData = async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      const [statsData, enquiriesData] = await Promise.all([
        api.getAdminStats(token),
        api.getAdminEnquiries(token, {
          status: enquiryFilterStatus,
          q: enquirySearch,
        }),
      ]);
      setStats(statsData);
      setEnquiries(enquiriesData.items);
      setTotalEnquiries(enquiriesData.total);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingData(false);
    }
  };

  // Load Products for product management tab
  const loadAdminProducts = async () => {
    try {
      const res = await api.getProducts({
        q: productSearch,
        page: productPage,
        limit: 15,
      });
      setAdminProducts(res.items);
      setTotalProducts(res.total);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadDashboardData();
    }
  }, [isAuthenticated, enquiryFilterStatus]);

  useEffect(() => {
    if (isAuthenticated && activeTab === 'products') {
      loadAdminProducts();
    }
  }, [isAuthenticated, activeTab, productSearch, productPage]);

  // Open Enquiry Detail Drawer
  const handleSelectEnquiry = (enq: any) => {
    setSelectedEnquiry(enq);
    setEditStatus(enq.status);
    setEditPriority(enq.priority);
    setEditAssigned(enq.assigned_to || '');
    setEditNotes(enq.internal_notes || '');
  };

  // Save Lead Status Update
  const handleSaveLeadUpdate = async () => {
    if (!token || !selectedEnquiry) return;
    setUpdatingLead(true);
    try {
      await api.updateEnquiry(token, selectedEnquiry.id, {
        status: editStatus,
        priority: editPriority,
        assigned_to: editAssigned,
        internal_notes: editNotes,
      });
      setSelectedEnquiry(null);
      loadDashboardData();
    } catch (err: any) {
      alert(err.message || 'Failed to update lead');
    } finally {
      setUpdatingLead(false);
    }
  };

  // Toggle Featured Status for Product
  const handleToggleFeatured = async (product: Product) => {
    if (!token) return;
    try {
      await api.updateProduct(token, product.id, {
        is_featured: !product.is_featured,
      });
      loadAdminProducts();
    } catch (err) {
      console.error(err);
    }
  };

  // Authenticated CSV Export trigger (Blob download)
  const handleExportCsv = async (mode: 'itemized' | 'summary' = 'itemized') => {
    if (!token) return;
    try {
      setIsExporting(true);
      const blob = await api.exportAdminEnquiriesCsv(token, mode);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hsmle_rfq_${mode}_export_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to export enquiries CSV');
    } finally {
      setIsExporting(false);
    }
  };

  // Safe SQLite Hot-Backup trigger
  const handleTriggerBackup = async () => {
    if (!token) return;
    if (user?.role !== 'admin') {
      alert('Only administrators with the super-admin role can trigger database backups.');
      return;
    }
    const confirmed = window.confirm(
      'Create an instant verified hot-backup of the live SQLite database (backend_portal.db)?'
    );
    if (!confirmed) return;

    try {
      setIsBackingUp(true);
      setBackupStatusMessage(null);
      const res = await api.triggerDatabaseBackup(token);
      setBackupStatusMessage(
        `Database backup created: ${res.filename} (${(res.size_bytes / 1024).toFixed(1)} KB) — Integrity: ${res.integrity}`
      );
      setTimeout(() => setBackupStatusMessage(null), 10000);
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Database backup failed');
    } finally {
      setIsBackingUp(false);
    }
  };

  // Authenticated Email Retry
  const handleRetryEmail = async (enquiryId: number, target: 'customer' | 'sales', key: string) => {
    if (!token) return;
    setRetryingEmailKey(key);
    setRetryStatusMessage(null);
    try {
      const res = await api.retryEnquiryEmail(token, enquiryId, target);
      setRetryStatusMessage({
        text: res.message,
        isError: !res.success,
      });
      // Refresh pipeline list and update the open modal record
      const enquiriesData = await api.getAdminEnquiries(token, {
        status: enquiryFilterStatus,
        q: enquirySearch,
      });
      setEnquiries(enquiriesData.items);
      const updated = enquiriesData.items.find((item: any) => item.id === enquiryId);
      if (updated) {
        setSelectedEnquiry(updated);
      }
    } catch (err: any) {
      setRetryStatusMessage({
        text: err.message || 'Email retry failed.',
        isError: true,
      });
    } finally {
      setRetryingEmailKey(null);
    }
  };

  // Authenticated SMS Retry
  const handleRetrySms = async (enquiryId: number, key: string) => {
    if (!token) return;
    setRetryingSmsKey(key);
    setRetryStatusMessage(null);
    try {
      const res = await api.retryEnquirySms(token, enquiryId);
      setRetryStatusMessage({
        text: res.message,
        isError: !res.success,
      });
      // Refresh pipeline list and update the open modal record
      const enquiriesData = await api.getAdminEnquiries(token, {
        status: enquiryFilterStatus,
        q: enquirySearch,
      });
      setEnquiries(enquiriesData.items);
      const updated = enquiriesData.items.find((item: any) => item.id === enquiryId);
      if (updated) {
        setSelectedEnquiry(updated);
      }
    } catch (err: any) {
      setRetryStatusMessage({
        text: err.message || 'SMS retry failed.',
        isError: true,
      });
    } finally {
      setRetryingSmsKey(null);
    }
  };

  // Authenticated WhatsApp Retry
  const handleRetryWhatsApp = async (enquiryId: number, key: string) => {
    if (!token) return;
    setRetryingWhatsAppKey(key);
    setRetryStatusMessage(null);
    try {
      const res = await api.retryEnquiryWhatsApp(token, enquiryId);
      setRetryStatusMessage({
        text: res.message,
        isError: !res.success,
      });
      // Refresh pipeline list and update the open modal record
      const enquiriesData = await api.getAdminEnquiries(token, {
        status: enquiryFilterStatus,
        q: enquirySearch,
      });
      setEnquiries(enquiriesData.items);
      const updated = enquiriesData.items.find((item: any) => item.id === enquiryId);
      if (updated) {
        setSelectedEnquiry(updated);
      }
    } catch (err: any) {
      setRetryStatusMessage({
        text: err.message || 'WhatsApp retry failed.',
        isError: true,
      });
    } finally {
      setRetryingWhatsAppKey(null);
    }
  };

  // Open a usable web compose flow, with a native mail fallback for devices without Gmail.
  const handleComposeProposalEmail = () => {
    if (!selectedEnquiry) return;

    const draft = buildProposalEmailDraft(selectedEnquiry);
    if (!draft.to) {
      setRetryStatusMessage({
        text: 'This enquiry does not contain a valid customer email address.',
        isError: true,
      });
      return;
    }

    const query = new URLSearchParams({
      view: 'cm',
      fs: '1',
      tf: '1',
      to: draft.to,
      su: draft.subject,
      body: draft.body,
    });
    const gmailComposeUrl = `https://mail.google.com/mail/?${query.toString()}`;
    const mailtoUrl = `mailto:${encodeURIComponent(draft.to)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`;
    const composeWindow = window.open(gmailComposeUrl, '_blank', 'noopener,noreferrer');

    if (!composeWindow) {
      window.location.href = mailtoUrl;
    }
  };

  // Status Badge Helper
  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'New':
        return 'bg-amber-100 text-amber-900 border-amber-300';
      case 'Under Review':
        return 'bg-sky-100 text-sky-900 border-sky-300';
      case 'Contacted':
        return 'bg-indigo-100 text-indigo-900 border-indigo-300';
      case 'Quotation Sent':
        return 'bg-purple-100 text-purple-900 border-purple-300';
      case 'Negotiation':
        return 'bg-yellow-100 text-yellow-900 border-yellow-300';
      case 'Converted':
        return 'bg-emerald-100 text-emerald-900 border-emerald-300';
      case 'Closed':
        return 'bg-slate-100 text-slate-800 border-slate-300';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  // 1. LOGIN SCREEN (If not authenticated)
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F5F4F0] px-4 py-20 animate-fadeIn">
        <div className="max-w-md mx-auto bg-white border border-[#E5E5E5] rounded-2xl p-8 shadow-xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 bg-[#171717] text-white rounded-xl flex items-center justify-center mx-auto shadow-md">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-black text-[#171717] tracking-tight">
              HSMLE Staff Administration
            </h2>
            <p className="text-xs text-[#525252] font-medium">
              Secure access to customer inquiries, RFQ pipeline, and catalogue management.
            </p>
          </div>

          {loginError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4" autoComplete="off">
            <div>
              <label className="block text-xs font-bold text-[#171717] mb-1">Username</label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full text-xs font-medium px-3.5 py-2.5 border border-[#E5E5E5] rounded-lg focus:outline-hidden focus:border-[#171717]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#171717] mb-1">Password</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full text-xs font-medium px-3.5 py-2.5 border border-[#E5E5E5] rounded-lg focus:outline-hidden focus:border-[#171717]"
              />
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-2.5 bg-[#171717] hover:bg-[#262626] disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              {isLoggingIn ? 'Authenticating...' : 'Sign In to Portal'}
            </button>
          </form>

        </div>
      </div>
    );
  }

  // 2. AUTHENTICATED ADMIN DASHBOARD
  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8 animate-fadeIn bg-[#F5F4F0] min-h-screen">
      {/* Top Admin Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#E5E5E5] gap-4">
        <div>
          <span className="text-xs font-black uppercase tracking-widest text-[#171717]">
            Administrative Management
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-[#171717] tracking-tight">
            HSMLE Commercial Business Portal
          </h1>
          <p className="text-xs text-[#525252] mt-0.5">
            Logged in as <strong className="text-[#171717]">{user?.full_name || user?.username}</strong> ({user?.role})
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={loadDashboardData}
            className="p-2 border border-[#E5E5E5] rounded-lg text-[#525252] hover:bg-[#F5F5F5] transition-colors cursor-pointer"
            title="Refresh Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {/* Super-admin Protected Database Backup */}
          {user?.role === 'admin' && (
            <button
              onClick={handleTriggerBackup}
              disabled={isBackingUp}
              className="px-3.5 py-2 bg-[#171717] hover:bg-black text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
              title="Perform a verified SQLite hot-backup"
            >
              <DatabaseBackup className={`w-3.5 h-3.5 ${isBackingUp ? 'animate-spin' : ''}`} />
              <span>{isBackingUp ? 'Backing Up...' : 'Backup DB'}</span>
            </button>
          )}

          <button
            onClick={() => handleExportCsv('itemized')}
            disabled={isExporting}
            className="px-3.5 py-2 bg-[#171717] hover:bg-[#262626] text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            title="Download detailed itemized CSV (preserves all products, models, quantities & specs)"
          >
            <Download className={`w-3.5 h-3.5 ${isExporting ? 'animate-bounce' : ''}`} />
            <span>{isExporting ? 'Exporting...' : 'Export CSV'}</span>
          </button>

          <button
            onClick={logout}
            className="px-3.5 py-2 bg-[#F5F5F5] hover:bg-[#E5E5E5] text-[#171717] rounded-lg text-xs font-bold flex items-center space-x-1 border border-[#E5E5E5] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Backup Status Notification Banner */}
      {backupStatusMessage && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-xl flex items-center justify-between text-xs font-semibold shadow-xs animate-in fade-in">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{backupStatusMessage}</span>
          </div>
          <button
            onClick={() => setBackupStatusMessage(null)}
            className="text-emerald-700 hover:text-emerald-950 p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Statistic Cards */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="bg-white border border-[#E5E5E5] rounded-xl p-4 shadow-xs">
            <span className="text-[11px] font-bold text-[#525252] uppercase">Total RFQs</span>
            <span className="block text-2xl font-black text-[#171717] mt-1">{stats.total_enquiries}</span>
            <span className="text-[10px] text-[#525252]">Persistent database records</span>
          </div>

          <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl p-4 shadow-xs">
            <span className="text-[11px] font-bold text-amber-700 uppercase">New Leads</span>
            <span className="block text-2xl font-black text-amber-900 mt-1">{stats.new_enquiries}</span>
            <span className="text-[10px] text-amber-700 font-medium">Pending sales review</span>
          </div>

          <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl p-4 shadow-xs">
            <span className="text-[11px] font-bold text-[#171717] uppercase">In Pipeline</span>
            <span className="block text-2xl font-black text-[#171717] mt-1">{stats.in_review_enquiries}</span>
            <span className="text-[10px] text-[#525252] font-medium">Quote sent / Under review</span>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 shadow-xs">
            <span className="text-[11px] font-bold text-emerald-800 uppercase">Converted</span>
            <span className="block text-2xl font-black text-emerald-900 mt-1">{stats.converted_enquiries}</span>
            <span className="text-[10px] text-emerald-700 font-medium">Orders finalized</span>
          </div>

          <div className="bg-red-50 border border-red-200 rounded-xl p-4 shadow-xs">
            <span className="text-[11px] font-bold text-red-800 uppercase">High Priority</span>
            <span className="block text-2xl font-black text-red-900 mt-1">{stats.high_priority}</span>
            <span className="text-[10px] text-red-700 font-medium">Immediate follow-up</span>
          </div>

          <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl p-4 shadow-xs">
            <span className="text-[11px] font-bold text-[#525252] uppercase">Active Catalog</span>
            <span className="block text-2xl font-black text-[#171717] mt-1">{stats.total_products}</span>
            <span className="text-[10px] text-[#525252]">19 machine categories</span>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-[#E5E5E5] space-x-6 text-xs font-black uppercase tracking-wider">
        <button
          onClick={() => setActiveTab('leads')}
          className={`pb-3.5 transition-colors flex items-center space-x-1.5 border-b-2 cursor-pointer ${
            activeTab === 'leads'
              ? 'border-[#171717] text-[#171717]'
              : 'border-transparent text-[#525252] hover:text-[#171717]'
          }`}
        >
          <Inbox className="w-4 h-4" />
          <span>Quotation Enquiries ({totalEnquiries})</span>
        </button>

        <button
          onClick={() => setActiveTab('products')}
          className={`pb-3.5 transition-colors flex items-center space-x-1.5 border-b-2 cursor-pointer ${
            activeTab === 'products'
              ? 'border-[#171717] text-[#171717]'
              : 'border-transparent text-[#525252] hover:text-[#171717]'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Catalogue Manager ({totalProducts || 125})</span>
        </button>
      </div>

      {/* TAB 1: LEADS MANAGEMENT PIPELINE */}
      {activeTab === 'leads' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-[#E5E5E5] shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#525252]">Pipeline Status:</span>
              {['All', 'New', 'Under Review', 'Contacted', 'Quotation Sent', 'Converted', 'Closed'].map((st) => (
                <button
                  key={st}
                  onClick={() => setEnquiryFilterStatus(st)}
                  className={`text-xs px-3 py-1.5 rounded-lg transition-colors font-bold cursor-pointer ${
                    enquiryFilterStatus === st
                      ? 'bg-[#171717] text-white'
                      : 'bg-[#F5F5F5] text-[#525252] hover:bg-[#E5E5E5] border border-[#E5E5E5]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Lead Search */}
            <div className="relative w-full sm:w-72">
              <input
                type="text"
                placeholder="Search by reference, buyer, company..."
                value={enquirySearch}
                onChange={(e) => setEnquirySearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadDashboardData()}
                className="w-full text-xs px-3.5 py-2 pr-8 border border-[#E5E5E5] rounded-lg focus:outline-hidden focus:border-[#171717]"
              />
              <button
                onClick={loadDashboardData}
                className="absolute right-2.5 top-2.5 text-[#525252] hover:text-[#171717] cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Enquiries Table */}
          <div className="bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden shadow-xs">
            <table className="min-w-full divide-y divide-[#E5E5E5] text-xs">
              <thead className="bg-[#F5F5F5]">
                <tr>
                  <th className="px-4 py-3.5 text-left font-black text-[#171717]">Enquiry Ref</th>
                  <th className="px-4 py-3.5 text-left font-black text-[#171717]">Client / Company</th>
                  <th className="px-4 py-3.5 text-left font-black text-[#171717]">Inquired Machines</th>
                  <th className="px-4 py-3.5 text-left font-black text-[#171717]">Status</th>
                  <th className="px-4 py-3.5 text-left font-black text-[#171717]">Priority</th>
                  <th className="px-4 py-3.5 text-left font-black text-[#171717]">Notifications</th>
                  <th className="px-4 py-3.5 text-right font-black text-[#171717]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] bg-white">
                {loadingData ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-[#525252] font-medium">
                      Loading persistent inquiries from database...
                    </td>
                  </tr>
                ) : enquiries.length > 0 ? (
                  enquiries.map((enq: any) => (
                    <tr key={enq.id} className="hover:bg-[#F5F5F5] transition-colors">
                      <td className="px-4 py-3.5 font-mono font-black text-[#171717] whitespace-nowrap">
                        {enq.rfq_number}
                        <span className="block text-[10px] text-[#525252] font-normal">
                          {new Date(enq.created_at).toLocaleDateString()}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="font-extrabold text-[#171717] block">{enq.customer_name}</span>
                        <span className="text-[11px] text-[#525252] block truncate max-w-xs font-medium">
                          {enq.company_name || 'Independent Client'} · {enq.city || 'India'}
                        </span>
                        <div className="flex items-center space-x-2 pt-0.5">
                          <a href={`tel:${enq.phone}`} className="text-[10px] font-mono font-bold text-[#171717] hover:underline">
                            {enq.phone}
                          </a>
                          <span className="text-slate-300">|</span>
                          <a href={`mailto:${enq.email}`} className="text-[10px] text-[#525252] hover:underline truncate max-w-[120px]">
                            {enq.email}
                          </a>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="space-y-0.5 max-w-xs">
                          {enq.items?.map((it: any, i: number) => (
                            <span key={i} className="block text-[11px] text-[#171717] font-bold truncate">
                              • {it.product_name} {it.quantity > 1 ? `(Qty: ${it.quantity})` : ''}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-black px-2.5 py-0.5 rounded-md border ${getStatusBadge(
                            enq.status
                          )}`}
                        >
                          {enq.status}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${
                            enq.priority === 'Urgent' || enq.priority === 'High'
                              ? 'bg-red-100 text-red-800 font-black'
                              : 'bg-slate-100 text-[#525252]'
                          }`}
                        >
                          {enq.priority}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                        <div className="flex items-center space-x-1.5">
                          {enq.notifications?.map((notif: any, ni: number) => (
                            <span
                              key={ni}
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                notif.status === 'delivered'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : notif.status === 'accepted'
                                  ? 'bg-blue-100 text-blue-800'
                                  : notif.status === 'mocked'
                                  ? 'bg-purple-100 text-purple-800'
                                  : notif.status === 'sent'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : notif.status === 'failed'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-slate-100 text-[#525252]'
                              }`}
                              title={
                                notif.channel === 'whatsapp' && notif.status === 'awaiting_credentials'
                                  ? `whatsapp: Auto API not configured — Click-to-Chat available (${notif.recipient})`
                                  : `${notif.channel}: ${notif.status} (${notif.recipient})`
                              }
                            >
                              {notif.channel.slice(0, 1).toUpperCase()}
                            </span>
                          ))}
                          {(!enq.notifications || enq.notifications.length === 0) && (
                            <span className="text-[10px] text-[#525252]">None</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          onClick={() => handleSelectEnquiry(enq)}
                          className="px-3 py-1.5 bg-[#171717] hover:bg-[#262626] text-white rounded-lg text-xs font-black transition-colors cursor-pointer"
                        >
                          Manage Lead
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-[#525252] font-medium">
                      No quotation enquiries found in this view.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCT CATALOGUE MANAGEMENT */}
      {activeTab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-[#E5E5E5]">
            <span className="text-xs font-bold text-[#171717]">
              Verified Catalogue Records (Total: {totalProducts})
            </span>
            <div className="relative w-full sm:w-64">
              <input
                type="text"
                placeholder="Search products..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="w-full text-xs px-3.5 py-2 border border-[#E5E5E5] rounded-lg focus:outline-hidden focus:border-[#171717]"
              />
            </div>
          </div>

          <div className="bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden shadow-xs">
            <table className="min-w-full divide-y divide-[#E5E5E5] text-xs">
              <thead className="bg-[#F5F5F5]">
                <tr>
                  <th className="px-4 py-3 text-left font-black text-[#171717]">Image</th>
                  <th className="px-4 py-3 text-left font-black text-[#171717]">Machine Name</th>
                  <th className="px-4 py-3 text-left font-black text-[#171717]">Model</th>
                  <th className="px-4 py-3 text-left font-black text-[#171717]">Category</th>
                  <th className="px-4 py-3 text-left font-black text-[#171717]">Homepage Featured</th>
                  <th className="px-4 py-3 text-right font-black text-[#171717]">Datasheet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] bg-white">
                {adminProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F5F5F5] transition-colors">
                    <td className="px-4 py-2.5">
                      {p.images?.[0] ? (
                        <img
                          src={p.images[0]}
                          alt={p.name}
                          className="w-12 h-12 object-contain rounded-lg border border-[#E5E5E5] p-0.5 bg-white"
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <div className="w-12 h-12 bg-[#F5F5F5] rounded-lg flex items-center justify-center text-[10px] text-[#525252]">
                          N/A
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-2.5 font-extrabold text-[#171717] max-w-sm truncate">
                      {p.name}
                    </td>

                    <td className="px-4 py-2.5 font-mono font-bold text-[#525252]">
                      {p.model_number || '—'}
                    </td>

                    <td className="px-4 py-2.5 text-[#525252] font-medium capitalize">
                      {p.category_slug.replace(/-/g, ' ')}
                    </td>

                    <td className="px-4 py-2.5">
                      <button
                        onClick={() => handleToggleFeatured(p)}
                        className={`text-xs px-2.5 py-1 rounded-md font-black border transition-colors cursor-pointer ${
                          p.is_featured
                            ? 'bg-[#F5F5F5] text-[#171717] border-[#E5E5E5]'
                            : 'bg-[#F5F5F5] text-[#525252] border-[#E5E5E5] hover:bg-[#E5E5E5]'
                        }`}
                      >
                        {p.is_featured ? '★ Featured' : 'Standard'}
                      </button>
                    </td>

                    <td className="px-4 py-2.5 text-right">
                      <a
                        href={buildApiUrl(`/documents/brochure/${p.slug}`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#171717] font-bold hover:underline"
                      >
                        Download PDF ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LEAD MANAGEMENT DRAWER / MODAL */}
      {selectedEnquiry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#E5E5E5] w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 bg-[#171717] text-white flex justify-between items-center sticky top-0 z-10 rounded-t-2xl">
              <div>
                <h3 className="font-black text-sm tracking-wide">
                  Enquiry Pipeline Record: {selectedEnquiry.rfq_number}
                </h3>
                <span className="text-[11px] text-slate-300">
                  Received {new Date(selectedEnquiry.created_at).toLocaleString()}
                </span>
              </div>
              <button
                onClick={() => setSelectedEnquiry(null)}
                className="text-slate-300 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs">
              {/* Buyer Snapshot & Direct Contact Actions */}
              <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-xl p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-[#525252] font-bold block">Customer Full Name</span>
                    <span className="text-[#171717] font-black">{selectedEnquiry.customer_name}</span>
                  </div>
                  <div>
                    <span className="text-[#525252] font-bold block">Company / Firm</span>
                    <span className="text-[#171717] font-black">{selectedEnquiry.company_name || 'Individual'}</span>
                  </div>
                  <div>
                    <span className="text-[#525252] font-bold block">Email</span>
                    <span className="font-bold text-[#171717]">{selectedEnquiry.email}</span>
                  </div>
                  <div>
                    <span className="text-[#525252] font-bold block">Contact Phone</span>
                    <span className="font-mono font-bold text-[#171717]">{selectedEnquiry.phone}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-[#525252] font-bold block">Delivery Location</span>
                    <span className="text-[#171717] font-semibold">
                      {selectedEnquiry.city ? `${selectedEnquiry.city}, ${selectedEnquiry.state || ''}` : 'Not provided'}
                    </span>
                  </div>
                </div>

                {/* Direct Telephony & WhatsApp Outreach Actions */}
                <div className="pt-2 border-t border-[#E5E5E5] flex flex-wrap gap-2">
                  <a
                    href={`tel:${selectedEnquiry.phone}`}
                    className="px-3 py-1.5 bg-[#171717] hover:bg-[#262626] text-white font-bold rounded-md flex items-center space-x-1"
                  >
                    <Phone className="w-3.5 h-3.5 text-slate-300" />
                    <span>Call Customer</span>
                  </a>

                  <a
                    href={`https://wa.me/${selectedEnquiry.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                      `Hello ${selectedEnquiry.customer_name}, this is HSMLE INDIA Corporation regarding your Quotation Request Ref: ${selectedEnquiry.rfq_number}.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-md flex items-center space-x-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp Customer</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleComposeProposalEmail}
                    className="px-3 py-1.5 bg-white hover:bg-[#F5F5F5] text-[#171717] border border-[#E5E5E5] font-bold rounded-md flex items-center space-x-1"
                    title="Open a pre-filled proposal draft in Gmail; falls back to the installed mail app"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#525252]" />
                    <span>Compose Proposal Email</span>
                  </button>
                </div>
              </div>

              {/* Machinery Inquired */}
              <div>
                <span className="font-black text-[#171717] uppercase tracking-wider block mb-2">
                  Inquired Equipment
                </span>
                <div className="border border-[#E5E5E5] rounded-xl divide-y divide-[#E5E5E5]">
                  {selectedEnquiry.items?.map((it: any, idx: number) => (
                    <div key={idx} className="p-3.5 flex justify-between items-center">
                      <div>
                        <span className="font-extrabold text-[#171717] block">{it.product_name}</span>
                        {it.model_number && (
                          <span className="font-mono text-[#525252] text-[11px] font-bold">
                            Model: {it.model_number}
                          </span>
                        )}
                      </div>
                      <span className="font-black text-[#171717] bg-[#F5F5F5] border border-[#E5E5E5] px-2.5 py-1 rounded-md">
                        Qty: {it.quantity}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Notification Delivery Records */}
              {selectedEnquiry.notifications && selectedEnquiry.notifications.length > 0 && (
                <div>
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-2">
                    <span className="font-black text-[#171717] uppercase tracking-wider block">
                      Automated Notification Logs
                    </span>
                    <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2">
                      {getNotificationConfigurationWarnings(selectedEnquiry.notifications).map((warning) => (
                        <span
                          key={warning.channel}
                          className={`max-w-full break-words text-[11px] font-bold px-2.5 py-1 rounded-md border ${
                            warning.channel === 'sms'
                              ? 'bg-red-100 text-red-800 border-red-200'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                          title={warning.message}
                        >
                          {warning.message}
                        </span>
                      ))}
                      {retryStatusMessage && (
                        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-md ${
                          retryStatusMessage.isError ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {retryStatusMessage.text}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="border border-[#E5E5E5] rounded-xl divide-y divide-[#E5E5E5] bg-[#F5F5F5]">
                    {selectedEnquiry.notifications.map((notif: any, nIdx: number) => {
                      const isCustomerEmail = notif.channel === 'email' && notif.recipient === selectedEnquiry.email;
                      const target: 'customer' | 'sales' = isCustomerEmail ? 'customer' : 'sales';
                      const retryKey = `${selectedEnquiry.id}-${notif.channel}-${target}-${nIdx}`;
                      const isRetrying = retryingEmailKey === retryKey;
                      const smsRetryKey = `${selectedEnquiry.id}-sms-${nIdx}`;
                      const isSmsRetrying = retryingSmsKey === smsRetryKey;
                      const waRetryKey = `${selectedEnquiry.id}-whatsapp-${nIdx}`;
                      const isWaRetrying = retryingWhatsAppKey === waRetryKey;

                      const notificationMessage = notif.error || getNotificationConfigurationMessage(notif);

                      return (
                        <div key={nIdx} className="p-3 md:p-4 space-y-3 text-[11px]">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                              <span className="font-bold text-[#171717]">{formatNotificationChannel(notif.channel)}:</span>
                              <span className="text-[#525252] font-mono break-all">{notif.recipient}</span>
                              {notif.sent_at ? (
                                <span className="text-[10px] text-slate-400">
                                  · Sent {new Date(notif.sent_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              ) : notif.created_at ? (
                                <span className="text-[10px] text-slate-400">
                                  · Logged {new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              ) : null}
                            </div>
                            
                            <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2 shrink-0">
                              <span className={`px-2.5 py-1 rounded-md font-bold ${getNotificationStatusClasses(notif)}`}>
                                {formatNotificationStatus(notif)}
                              </span>

                              {notif.channel === 'email' && (
                                notif.status === 'sent' ? (
                                  <span className="inline-flex items-center text-[10px] text-emerald-700 font-bold space-x-0.5">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>Acknowledged</span>
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => handleRetryEmail(selectedEnquiry.id, target, retryKey)}
                                    disabled={isRetrying}
                                    className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] text-[#171717] rounded text-[10px] font-bold flex items-center space-x-1 cursor-pointer transition-colors shadow-2xs disabled:opacity-60"
                                    title="Retry email dispatch using current provider settings"
                                  >
                                    <RefreshCw className={`w-3 h-3 text-[#171717] ${isRetrying ? 'animate-spin' : ''}`} />
                                    <span>{isRetrying ? 'Retrying...' : 'Retry Email'}</span>
                                  </button>
                                )
                              )}

                              {notif.channel === 'sms' && (
                                notif.status === 'delivered' ? (
                                  <span className="inline-flex items-center text-[10px] text-emerald-700 font-bold space-x-0.5">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>Delivered</span>
                                  </span>
                                ) : notif.status === 'accepted' ? (
                                  <span className="inline-flex items-center text-[10px] text-blue-700 font-bold space-x-0.5">
                                    <CheckCircle2 className="w-3 h-3 text-blue-600" />
                                    <span>Accepted by Provider</span>
                                  </span>
                                ) : notif.status === 'mocked' ? (
                                  <span className="inline-flex items-center text-[10px] text-purple-700 font-bold space-x-0.5">
                                    <CheckCircle2 className="w-3 h-3 text-purple-600" />
                                    <span>Mocked</span>
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => handleRetrySms(selectedEnquiry.id, smsRetryKey)}
                                    disabled={isSmsRetrying}
                                    className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] text-[#171717] rounded text-[10px] font-bold flex items-center space-x-1 cursor-pointer transition-colors shadow-2xs disabled:opacity-60"
                                    title="Retry SMS dispatch using current provider settings"
                                  >
                                    <RefreshCw className={`w-3 h-3 text-[#171717] ${isSmsRetrying ? 'animate-spin' : ''}`} />
                                    <span>{isSmsRetrying ? 'Retrying...' : 'Retry SMS'}</span>
                                  </button>
                                )
                              )}

                              {notif.channel === 'whatsapp' && (
                                notif.status === 'read' ? (
                                  <span className="inline-flex items-center text-[10px] text-teal-700 font-bold space-x-0.5">
                                    <CheckCircle2 className="w-3 h-3 text-teal-600" />
                                    <span>Read</span>
                                  </span>
                                ) : notif.status === 'delivered' ? (
                                  <span className="inline-flex items-center text-[10px] text-emerald-700 font-bold space-x-0.5">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>Delivered</span>
                                  </span>
                                ) : notif.status === 'accepted' ? (
                                  <span className="inline-flex items-center text-[10px] text-blue-700 font-bold space-x-0.5">
                                    <CheckCircle2 className="w-3 h-3 text-blue-600" />
                                    <span>Accepted by Meta</span>
                                  </span>
                                ) : notif.status === 'sent' ? (
                                  <span className="inline-flex items-center text-[10px] text-emerald-700 font-bold space-x-0.5">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>Sent</span>
                                  </span>
                                ) : notif.status === 'not_opted_in' ? (
                                  <span className="inline-flex items-center text-[10px] text-slate-500 font-medium">
                                    <span>No Customer Consent</span>
                                  </span>
                                ) : notif.status === 'awaiting_credentials' ? (
                                  <span className="inline-flex items-center text-[10px] text-slate-500 font-medium">
                                    <span>wa.me available</span>
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => handleRetryWhatsApp(selectedEnquiry.id, waRetryKey)}
                                    disabled={isWaRetrying}
                                    className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] text-[#171717] rounded text-[10px] font-bold flex items-center space-x-1 cursor-pointer transition-colors shadow-2xs disabled:opacity-60"
                                    title="Retry WhatsApp template dispatch using current Meta Cloud API settings"
                                  >
                                    <RefreshCw className={`w-3 h-3 text-[#171717] ${isWaRetrying ? 'animate-spin' : ''}`} />
                                    <span>{isWaRetrying ? 'Retrying...' : 'Retry WhatsApp'}</span>
                                  </button>
                                )
                              )}
                            </div>
                          </div>

                          {notif.provider_message_id && (
                            <div className="text-[10px] text-slate-500 font-mono">
                              Message ID: {notif.provider_message_id}
                            </div>
                          )}

                          {notificationMessage && (
                            notif.channel === 'whatsapp' && notif.status === 'awaiting_credentials' ? (
                              <div className="text-[10px] text-slate-700 bg-slate-100 border border-slate-200 rounded p-1.5 leading-relaxed">
                                {notificationMessage}
                              </div>
                            ) : (
                              <div className="text-[10px] text-red-700 bg-red-50 border border-red-200 rounded p-1.5 leading-relaxed font-mono">
                                {notificationMessage}
                              </div>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Application Notes */}
              {selectedEnquiry.application_notes && (
                <div>
                  <span className="font-black text-[#171717] uppercase tracking-wider block mb-1">
                    Customer Application Requirements
                  </span>
                  <div className="p-3 bg-[#F5F5F5] border border-[#E5E5E5] rounded-lg text-[#171717] font-medium leading-relaxed">
                    {selectedEnquiry.application_notes}
                  </div>
                </div>
              )}

              {/* Edit Status & Internal Notes */}
              <div className="pt-3 border-t border-[#E5E5E5] space-y-4">
                <span className="font-black text-[#171717] uppercase tracking-wider block">
                  Update Lead Pipeline
                </span>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[#525252] font-bold mb-1">Lead Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E5E5E5] rounded-lg bg-white font-bold text-[#171717]"
                    >
                      <option value="New">New</option>
                      <option value="Under Review">Under Review</option>
                      <option value="Contacted">Contacted</option>
                      <option value="Quotation Sent">Quotation Sent</option>
                      <option value="Negotiation">Negotiation</option>
                      <option value="Converted">Converted</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[#525252] font-bold mb-1">Priority</label>
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E5E5E5] rounded-lg bg-white font-bold text-[#171717]"
                    >
                      <option value="Low">Low</option>
                      <option value="Normal">Normal</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[#525252] font-bold mb-1">Assigned Sales Engineer</label>
                  <input
                    type="text"
                    value={editAssigned}
                    onChange={(e) => setEditAssigned(e.target.value)}
                    placeholder="e.g. Metrology Division Lead / Ramesh Verma"
                    className="w-full px-3 py-2 border border-[#E5E5E5] rounded-lg font-medium text-[#171717]"
                  />
                </div>

                <div>
                  <label className="block text-[#525252] font-bold mb-1">Internal Notes & Discussion Log</label>
                  <textarea
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Log quotation sent date, discount terms, client feedback..."
                    className="w-full px-3 py-2 border border-[#E5E5E5] rounded-lg font-medium text-[#171717]"
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="pt-3 border-t border-[#E5E5E5] flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setSelectedEnquiry(null)}
                  className="px-4 py-2 font-bold text-[#525252] hover:bg-[#F5F5F5] rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={updatingLead}
                  onClick={handleSaveLeadUpdate}
                  className="px-6 py-2 bg-[#171717] hover:bg-[#262626] text-white font-black rounded-lg shadow-sm cursor-pointer transition-colors"
                >
                  {updatingLead ? 'Saving...' : 'Save Lead Updates'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
