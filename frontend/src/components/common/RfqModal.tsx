import React, { useState, useEffect } from 'react';
import { 
  X, Trash2, Plus, Minus, Send, CheckCircle2, 
  AlertCircle, MessageCircle, Phone,
  ShieldCheck, Loader2
} from 'lucide-react';
import { useRfq } from '../../context/RfqContext';
import { api, buildWhatsAppClickToChatUrl } from '../../services/api';

export const RfqModal: React.FC = () => {
  const {
    isRfqModalOpen,
    closeRfqModal,
    basket,
    removeFromBasket,
    updateQuantity,
    clearBasket,
    singleRfqProduct,
  } = useRfq();

  // Form State
  const [customerName, setCustomerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [applicationNotes, setApplicationNotes] = useState('');
  const [consent, setConsent] = useState(true);
  const [whatsappConsent, setWhatsappConsent] = useState(true);

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [whatsappNumber, setWhatsappNumber] = useState<string>('');
  const [submittedRfq, setSubmittedRfq] = useState<{
    rfq_number: string;
    product_name: string;
    message: string;
    customer_name: string;
    email: string;
    items_count: number;
    notifications?: { channel: string; status: string }[];
    items?: { product_name: string; model_number?: string | null; quantity: number }[];
  } | null>(null);

  useEffect(() => {
    if (isRfqModalOpen) {
      setErrorMessage(null);
      setSubmittedRfq(null);
      api.getCompanyInfo()
        .then((info) => {
          if (info.whatsapp_number) {
            setWhatsappNumber(info.whatsapp_number);
          }
        })
        .catch(() => {});
    }
  }, [isRfqModalOpen]);

  if (!isRfqModalOpen) return null;

  // Decide items to submit: either the single triggered product or the entire RFQ basket
  const itemsToSubmit = singleRfqProduct
    ? [
        {
          product_slug: singleRfqProduct.slug,
          product_name: singleRfqProduct.name,
          model_number: singleRfqProduct.model_number,
          image: singleRfqProduct.images?.[0] || null,
          quantity: 1,
          target_specs: '',
        },
      ]
    : basket;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (itemsToSubmit.length === 0) {
      setErrorMessage('Please add at least one machine to your quotation request.');
      return;
    }

    if (!customerName.trim() || !email.trim() || !phone.trim()) {
      setErrorMessage('Please provide your Full Name, Business Email, and Contact Phone number.');
      return;
    }

    if (!consent) {
      setErrorMessage('Please confirm authorization to receive quotation and technical specifications.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await api.submitEnquiry({
        customer_name: customerName,
        company_name: companyName,
        email: email,
        phone: phone,
        city: city,
        state: state,
        application_notes: applicationNotes,
        consent: consent,
        whatsapp_consent: whatsappConsent,
        items: itemsToSubmit.map((it) => ({
          product_slug: it.product_slug,
          product_name: it.product_name,
          model_number: it.model_number,
          quantity: it.quantity,
          target_specs: it.target_specs,
        })),
      });

      const submittedProductNames =
        response.items && response.items.length > 0
          ? response.items.map((it) => it.product_name).join(', ')
          : itemsToSubmit.map((it) => it.product_name).join(', ');

      const submittedItemsSnapshot = itemsToSubmit.map((it) => ({
        product_name: it.product_name,
        model_number: it.model_number,
        quantity: it.quantity,
      }));

      setSubmittedRfq({
        rfq_number: response.rfq_number,
        product_name: submittedProductNames || 'Industrial Testing Equipment',
        message: response.message,
        customer_name: response.customer?.full_name || customerName,
        email: response.customer?.email || email,
        items_count: response.items_count,
        notifications: response.notifications,
        items: submittedItemsSnapshot,
      });

      // Clear basket if the submission included the basket
      if (!singleRfqProduct) {
        clearBasket();
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error submitting quotation. Please contact our sales desk directly at +91 7065367774.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const whatsappInquiryUrl = submittedRfq
    ? buildWhatsAppClickToChatUrl(
        whatsappNumber,
        submittedRfq.rfq_number,
        submittedRfq.product_name
      )
    : '';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) closeRfqModal();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#171717]/80 backdrop-blur-xs animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rfq-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-[#E5E5E5] w-full max-w-4xl max-h-[92vh] overflow-y-auto flex flex-col">
        {/* Modal Top Bar */}
        <div className="px-6 py-4.5 bg-[#F5F4F0] border-b border-[#E5E5E5] relative flex items-center justify-between border-t-2 border-t-[#E1C755]">
          <div>
            <div className="flex items-center space-x-2">
              <span className="eyebrow-gold">HSMLE Commercial Proposals</span>
              <span className="hidden sm:inline-block text-[#E5E5E5]">|</span>
              <span className="hidden sm:inline-flex items-center text-[11px] font-semibold text-[#171717]">
                <ShieldCheck className="w-3.5 h-3.5 mr-1 text-[#171717]" /> ISO 9001:2015 Verified
              </span>
            </div>
            <h3 id="rfq-modal-title" className="text-lg sm:text-xl font-black text-[#171717] tracking-tight mt-0.5">
              Request a Commercial &amp; Technical Quotation
            </h3>
          </div>
          <button
            type="button"
            onClick={closeRfqModal}
            className="p-1.5 rounded-lg text-[#525252] hover:text-[#171717] hover:bg-white transition-colors"
            title="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-7">
          {submittedRfq ? (
            /* Submission Success State - Premium Monochrome Quotation Confirmation */
            <div className="text-center py-4 space-y-6">
              <div className="w-14 h-14 bg-[#F5F4F0] text-[#171717] rounded-full flex items-center justify-center mx-auto border border-[#E5E5E5]">
                <CheckCircle2 className="w-8 h-8 text-emerald-700" />
              </div>

              <div className="space-y-1.5">
                <span className="eyebrow-gold">Official Quotation Ticket</span>
                <h4 className="text-2xl font-black text-[#171717] tracking-tight">
                  Quotation Request Confirmed
                </h4>
                <p className="text-[#525252] text-xs sm:text-sm max-w-lg mx-auto leading-relaxed">
                  Your formal request has been recorded in the HSMLE metrology pipeline under Reference ID <strong className="text-[#171717]">{submittedRfq.rfq_number}</strong>. Our Ghaziabad sales engineering desk will review your technical requirements.
                </p>
              </div>

              {/* Reference & Machine Ticket */}
              <div className="bg-[#F5F4F0] border border-[#E5E5E5] rounded-xl p-5 max-w-lg mx-auto text-left shadow-2xs space-y-3.5">
                <div className="flex justify-between items-center pb-2.5 border-b border-[#E5E5E5] text-xs">
                  <span className="text-[#525252] font-semibold">RFQ Reference ID:</span>
                  <span className="font-mono font-black text-[#171717] text-sm bg-white px-3 py-1 rounded border border-[#E5E5E5] tracking-wide">
                    {submittedRfq.rfq_number}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[#777777] block text-[11px] font-medium">Recipient Name:</span>
                    <span className="font-bold text-[#171717]">{submittedRfq.customer_name}</span>
                  </div>
                  <div>
                    <span className="text-[#777777] block text-[11px] font-medium">Business Email:</span>
                    <span className="font-bold text-[#171717] truncate block">{submittedRfq.email}</span>
                  </div>
                </div>

                {/* Submitted Machine Details List */}
                <div className="pt-2 border-t border-[#E5E5E5]">
                  <span className="text-[#777777] block text-[11px] font-semibold mb-1.5 uppercase tracking-wider">
                    Inquired Equipment ({submittedRfq.items?.length || submittedRfq.items_count} item(s)):
                  </span>
                  <div className="space-y-1.5 bg-white border border-[#E5E5E5] rounded-lg p-2.5 max-h-36 overflow-y-auto">
                    {submittedRfq.items && submittedRfq.items.length > 0 ? (
                      submittedRfq.items.map((it, idx) => (
                        <div key={idx} className="flex justify-between items-center text-xs text-[#171717]">
                          <div className="min-w-0 pr-2">
                            <span className="font-bold truncate block">{it.product_name}</span>
                            {it.model_number && (
                              <span className="text-[10px] font-mono text-[#525252]">
                                Model: {it.model_number}
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-bold text-[11px] bg-[#F5F4F0] px-2 py-0.5 rounded border border-[#E5E5E5] shrink-0">
                            Qty: {it.quantity}
                          </span>
                        </div>
                      ))
                    ) : (
                      <span className="text-xs text-[#171717] font-medium">{submittedRfq.product_name}</span>
                    )}
                  </div>
                </div>

                {/* Next Steps Card */}
                <div className="pt-2 border-t border-[#E5E5E5] space-y-1.5">
                  <span className="text-[#777777] block text-[11px] font-semibold uppercase tracking-wider">
                    Next Verification Steps:
                  </span>
                  <ul className="text-[11px] text-[#525252] space-y-1 list-disc list-inside">
                    <li>Engineering review of technical test standards (ASTM/ISO) and sample specifications</li>
                    <li>Preparation of an official commercial proposal with pricing, delivery schedule, and calibration options</li>
                    <li>Direct technical consultation from HSMLE Ghaziabad sales engineering desk</li>
                  </ul>
                </div>
              </div>

              {/* Direct Outreach Options */}
              <div className="max-w-lg mx-auto flex flex-col sm:flex-row gap-3 pt-1">
                {whatsappInquiryUrl && (
                  <a
                    href={whatsappInquiryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 btn-gold btn-sm justify-center"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Chat on WhatsApp</span>
                  </a>
                )}

                <a
                  href="tel:+917065367774"
                  className="flex-1 btn btn-outline btn-sm justify-center bg-white"
                >
                  <Phone className="w-4 h-4 text-[#171717]" />
                  <span>Call: +91 7065367774</span>
                </a>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={closeRfqModal}
                  className="btn btn-outline btn-sm"
                >
                  Return to Catalogue
                </button>
              </div>
            </div>
          ) : (
            /* 2-Column Form Layout */
            <form onSubmit={handleSubmit}>
              {errorMessage && (
                <div className="mb-4 p-3.5 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="font-semibold">{errorMessage}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Left Column: Process Steps & Selected Machines */}
                <div className="lg:col-span-5 space-y-5">
                  {/* Process Steps */}
                  <div className="space-y-3.5 bg-[#F5F4F0] border border-[#E5E5E5] rounded-xl p-4">
                    <div className="space-y-0.5">
                      <div className="flex items-center space-x-2">
                        <span className="w-2 h-2 rounded-full bg-[#E1C755] shrink-0" />
                        <h4 className="text-xs font-bold text-[#171717] uppercase tracking-wider">
                          1. Submit Parameters
                        </h4>
                      </div>
                      <p className="text-[11px] text-[#525252] pl-4 leading-relaxed">
                        Specify required test standards (ASTM/ISO), capacity, or delivery schedule.
                      </p>
                    </div>

                    <div className="space-y-0.5 border-t border-[#E5E5E5] pt-2.5">
                      <div className="flex items-center space-x-2">
                        <span className="w-2 h-2 rounded-full bg-[#E1C755] shrink-0" />
                        <h4 className="text-xs font-bold text-[#171717] uppercase tracking-wider">
                          2. Technical Proposal
                        </h4>
                      </div>
                      <p className="text-[11px] text-[#525252] pl-4 leading-relaxed">
                        HSMLE engineers prepare a formal commercial offer with calibration options.
                      </p>
                    </div>

                    <div className="space-y-0.5 border-t border-[#E5E5E5] pt-2.5">
                      <div className="flex items-center space-x-2">
                        <span className="w-2 h-2 rounded-full bg-[#E1C755] shrink-0" />
                        <h4 className="text-xs font-bold text-[#171717] uppercase tracking-wider">
                          3. Dispatch &amp; Support
                        </h4>
                      </div>
                      <p className="text-[11px] text-[#525252] pl-4 leading-relaxed">
                        Supplied with manufacturer inspection report, 12-month warranty, and on-site support.
                      </p>
                    </div>
                  </div>

                  {/* Selected Equipment Basket List */}
                  <div>
                    <h4 className="text-xs font-bold text-[#171717] uppercase tracking-wider mb-2 flex items-center justify-between">
                      <span>Inquired Machinery ({itemsToSubmit.length})</span>
                      {singleRfqProduct && (
                        <span className="text-[10px] text-[#171717] font-bold lowercase bg-[#F5F4F0] px-2 py-0.5 rounded border border-[#E5E5E5]">
                          Single Product Quote
                        </span>
                      )}
                    </h4>

                    {itemsToSubmit.length === 0 ? (
                      <div className="p-5 border-2 border-dashed border-[#E5E5E5] rounded-xl text-center text-[#525252] text-xs">
                        Your quotation basket is empty. Browse the catalogue and click 'Add to RFQ' on any machine.
                      </div>
                    ) : (
                      <div className="border border-[#E5E5E5] rounded-xl divide-y divide-[#E5E5E5] max-h-56 overflow-y-auto">
                        {itemsToSubmit.map((item) => (
                          <div key={item.product_slug} className="p-2.5 sm:p-3 flex items-center justify-between gap-2.5 bg-white">
                            <div className="flex items-center space-x-2.5 min-w-0">
                              {item.image ? (
                                <img
                                  src={item.image}
                                  alt={item.product_name}
                                  className="w-10 h-10 object-contain rounded-md bg-[#F5F4F0] border border-[#E5E5E5] p-0.5 shrink-0"
                                  loading="lazy"
                                  decoding="async"
                                />
                              ) : (
                                <div className="w-10 h-10 bg-[#F5F4F0] rounded-md flex items-center justify-center text-[9px] font-bold text-[#171717] shrink-0">
                                  HSMLE
                                </div>
                              )}
                              <div className="min-w-0">
                                <span className="font-bold text-xs text-[#171717] block truncate">
                                  {item.product_name}
                                </span>
                                <span className="text-[10px] font-mono font-semibold text-[#525252]">
                                  {item.model_number ? `Model: ${item.model_number}` : 'Industrial Grade'}
                                </span>
                              </div>
                            </div>

                            {/* Quantity and Remove Controls */}
                            {!singleRfqProduct ? (
                              <div className="flex items-center space-x-1.5 shrink-0">
                                <div className="flex items-center border border-[#E5E5E5] rounded-md bg-white">
                                  <button
                                    type="button"
                                    onClick={() => updateQuantity(item.product_slug, item.quantity - 1)}
                                    className="p-1 hover:bg-[#F5F4F0] text-[#525252]"
                                    title="Decrease quantity"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="px-2 text-xs font-bold font-mono text-[#171717]">{item.quantity}</span>
                                  <button
                                    type="button"
                                    onClick={() => updateQuantity(item.product_slug, item.quantity + 1)}
                                    className="p-1 hover:bg-[#F5F4F0] text-[#525252]"
                                    title="Increase quantity"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeFromBasket(item.product_slug)}
                                  className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                                  title="Remove item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs font-semibold text-[#171717] shrink-0 bg-[#F5F4F0] px-2 py-0.5 rounded border border-[#E5E5E5]">
                                Qty: 1
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Quotation Form Fields */}
                <div className="lg:col-span-7 bg-[#F5F4F0] border border-[#E5E5E5] rounded-xl p-5 sm:p-6 space-y-4">
                  <div className="border-b border-[#E5E5E5] pb-2.5">
                    <span className="eyebrow-gold">Quotation Dispatch Target</span>
                    <h4 className="text-sm font-bold text-[#171717] mt-0.5">
                      Client &amp; Facility Contact Details
                    </h4>
                    <p className="text-[11px] text-[#525252] mt-0.5">
                      Required for official quotation dispatch and technical proposal routing.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="form-label">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Vikram Malhotra"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          className="form-input focus:ring-[#E1C755] focus:border-[#E1C755]"
                        />
                      </div>

                      <div>
                        <label className="form-label">
                          Company / Organization
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Apex Precision Engineering"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          className="form-input focus:ring-[#E1C755] focus:border-[#E1C755]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="form-label">
                          Business Email *
                        </label>
                        <input
                          type="email"
                          required
                          placeholder="v.malhotra@company.in"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="form-input focus:ring-[#E1C755] focus:border-[#E1C755]"
                        />
                      </div>

                      <div>
                        <label className="form-label">
                          Mobile / WhatsApp *
                        </label>
                        <input
                          type="tel"
                          required
                          placeholder="+91-XXXXX XXXXX"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="form-input focus:ring-[#E1C755] focus:border-[#E1C755]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="form-label">
                          Delivery City
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Pune / Faridabad"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="form-input focus:ring-[#E1C755] focus:border-[#E1C755]"
                        />
                      </div>

                      <div>
                        <label className="form-label">
                          State
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Maharashtra / UP"
                          value={state}
                          onChange={(e) => setState(e.target.value)}
                          className="form-input focus:ring-[#E1C755] focus:border-[#E1C755]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="form-label">
                        Application Notes &amp; Technical Requirements
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Details on specimen size, test standard (ASTM E384 / ASTM B117), test load range, or target delivery timeline..."
                        value={applicationNotes}
                        onChange={(e) => setApplicationNotes(e.target.value)}
                        className="form-input focus:ring-[#E1C755] focus:border-[#E1C755]"
                      />
                    </div>

                    <div className="flex items-start space-x-2 pt-1">
                      <input
                        type="checkbox"
                        id="rfq-consent"
                        checked={consent}
                        onChange={(e) => setConsent(e.target.checked)}
                        className="w-4 h-4 mt-0.5 rounded text-[#171717] focus:ring-[#E1C755] border-[#E5E5E5]"
                      />
                      <label htmlFor="rfq-consent" className="text-[11px] text-[#525252] leading-tight font-medium">
                        I authorize HSMLE INDIA Corporation to send technical specification proposals, pricing quotations, and NABL calibration details.
                      </label>
                    </div>

                    <div className="flex items-start space-x-2 pt-1">
                      <input
                        type="checkbox"
                        id="rfq-whatsapp-consent"
                        checked={whatsappConsent}
                        onChange={(e) => setWhatsappConsent(e.target.checked)}
                        className="w-4 h-4 mt-0.5 rounded text-[#171717] focus:ring-[#E1C755] border-[#E5E5E5]"
                      />
                      <label htmlFor="rfq-whatsapp-consent" className="text-[11px] text-[#525252] leading-tight font-medium">
                        I agree to receive quotation updates, technical drawings, and enquiry confirmation via WhatsApp.
                      </label>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={isSubmitting || itemsToSubmit.length === 0}
                        className="btn-gold btn-lg w-full flex items-center justify-center space-x-2"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Submitting to HSMLE Sales Desk...</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4" />
                            <span>Submit Quotation Request</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
