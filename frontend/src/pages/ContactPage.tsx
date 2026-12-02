import React, { useState, useEffect } from 'react';
import { 
  MapPin, Phone, Mail, Clock, Send, 
  CheckCircle2, AlertCircle, Building2, Factory, ShieldCheck,
  MessageCircle, ExternalLink, Loader2
} from 'lucide-react';
import { api, buildWhatsAppClickToChatUrl } from '../services/api';

export const ContactPage: React.FC = () => {
  const [customerName, setCustomerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [productRequirement, setProductRequirement] = useState('');
  const [whatsappConsent, setWhatsappConsent] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successReference, setSuccessReference] = useState<string | null>(null);
  const [submittedProduct, setSubmittedProduct] = useState<string>('General Commercial & Technical Enquiry');
  const [whatsappNumber, setWhatsappNumber] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    api.getCompanyInfo()
      .then((info) => {
        if (info.whatsapp_number) {
          setWhatsappNumber(info.whatsapp_number);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!customerName.trim() || !email.trim() || !phone.trim() || !productRequirement.trim()) {
      setErrorMessage('Please complete all required fields marked with an asterisk (*).');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.submitEnquiry({
        customer_name: customerName,
        company_name: companyName,
        email: email,
        phone: phone,
        city: city,
        application_notes: productRequirement,
        whatsapp_consent: whatsappConsent,
        items: [
          {
            product_name: 'General Commercial & Technical Enquiry',
            quantity: 1,
            target_specs: productRequirement,
          },
        ],
      });

      const resolvedProduct =
        res.items && res.items.length > 0
          ? res.items.map((it) => it.product_name).join(', ')
          : 'General Commercial & Technical Enquiry';
      setSubmittedProduct(resolvedProduct);
      setSuccessReference(res.rfq_number);
    } catch (err: any) {
      setErrorMessage(err.message || 'Error submitting enquiry. Please call our sales desk directly at +91 7065367774.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-[#FFFFFF] min-h-screen">
      <div className="container-site py-10 sm:py-14 space-y-12 sm:space-y-16">
        {/* Header Section */}
        <div className="border-b border-[#E5E5E5] pb-8 space-y-3">
          <div className="inline-flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-[#171717] bg-[#F5F4F0] px-3 py-1 rounded-md border border-[#E5E5E5]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755]"></span>
            <Building2 className="w-4 h-4 text-[#171717]" />
            <span>Corporate Head Office &amp; Works</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-[#171717] tracking-tight">
            Contact HSMLE INDIA Corporation
          </h1>
          <p className="text-sm sm:text-base text-[#525252] max-w-2xl leading-relaxed">
            Direct communication channels for machine quotations, technical demonstrations, custom load setups, calibration support, and factory visits.
          </p>
        </div>

        {/* Main Grid: Contact Cards & Direct Enquiry Form */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Column: Verified Locations & Contacts */}
          <div className="lg:col-span-5 space-y-5">
            {/* Registered Office Card */}
            <div className="bg-white border border-[#E5E5E5] rounded-xl p-5 sm:p-6 space-y-3 shadow-xs">
              <div className="flex items-center space-x-3 text-[#171717]">
                <div className="p-2.5 bg-[#F5F4F0] rounded-lg text-[#171717] border border-[#E5E5E5]">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#171717]">
                    Registered Head Office
                  </h3>
                  <span className="text-[11px] text-[#777777]">Administrative &amp; Sales Headquarters</span>
                </div>
              </div>
              <p className="text-xs text-[#525252] leading-relaxed">
                UGF-12 / 12A, Ansal Plaza-1, Chiranjeev Vihar, Ghaziabad, Uttar Pradesh 201002, India
              </p>
              <div className="text-xs text-[#525252] flex items-center space-x-2 pt-2 border-t border-[#E5E5E5]">
                <span className="font-medium text-[#777777]">Direct Landline:</span>
                <a href="tel:01204017357" className="font-bold text-[#171717] hover:underline">
                  0120-4017357
                </a>
              </div>
            </div>

            {/* Manufacturing Works Card */}
            <div className="bg-white border border-[#E5E5E5] rounded-xl p-5 sm:p-6 space-y-3 shadow-xs">
              <div className="flex items-center space-x-3 text-[#171717]">
                <div className="p-2.5 bg-[#F5F4F0] rounded-lg text-[#171717] border border-[#E5E5E5]">
                  <Factory className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#171717]">
                    Manufacturing &amp; Assembly Works
                  </h3>
                  <span className="text-[11px] text-[#777777]">Machinery Production &amp; Demonstration Lab</span>
                </div>
              </div>
              <p className="text-xs text-[#525252] leading-relaxed">
                Khasra No. 1250, Near Morta Bijli Ghar, Pillar No. 663, Meerut Road, Ghaziabad-201003, Uttar Pradesh
              </p>
              <div className="text-xs text-[#525252] flex items-center space-x-2 pt-2 border-t border-[#E5E5E5]">
                <span className="font-medium text-[#777777]">Direct Helpline:</span>
                <a href="tel:+917065367774" className="font-bold text-[#171717] hover:underline">
                  +91 7065367774
                </a>
              </div>
            </div>

            {/* Email, Working Hours & WhatsApp */}
            <div className="bg-[#F5F4F0] border border-[#E5E5E5] rounded-xl p-5 sm:p-6 space-y-3.5 text-xs">
              <div className="flex items-center space-x-3 text-[#525252]">
                <Mail className="w-4 h-4 text-[#171717] shrink-0" />
                <div>
                  <span className="text-[#777777] block text-[11px] font-medium">Official Corporate Communication:</span>
                  <a href="mailto:info@hsmleindia.com" className="font-bold text-[#171717] hover:underline">
                    info@hsmleindia.com
                  </a>
                </div>
              </div>

              <div className="flex items-center space-x-3 text-[#525252] pt-2 border-t border-[#E5E5E5]">
                <Clock className="w-4 h-4 text-[#171717] shrink-0" />
                <div>
                  <span className="text-[#777777] block text-[11px] font-medium">Factory &amp; Office Hours:</span>
                  <span className="font-semibold text-[#171717]">
                    Monday to Saturday: 9:30 AM – 6:30 PM (IST)
                  </span>
                </div>
              </div>

              {whatsappNumber && (
                <div className="pt-2 border-t border-[#E5E5E5]">
                  <a
                    href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
                      'Hello HSMLE, I would like to enquire about your testing instruments'
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline btn-sm w-full bg-white hover:bg-[#171717] hover:text-white transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    <span>Chat on WhatsApp Sales Desk</span>
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Direct Enquiry Form */}
          <div className="lg:col-span-7 bg-white border border-[#E5E5E5] rounded-xl p-6 sm:p-8 shadow-xs">
            {successReference ? (
              <div className="text-center py-10 space-y-4">
                <div className="w-16 h-16 bg-[#F5F4F0] text-[#171717] rounded-full flex items-center justify-center mx-auto border border-[#E5E5E5]">
                  <CheckCircle2 className="w-10 h-10 text-emerald-700" />
                </div>
                <h3 className="text-2xl font-black text-[#171717]">Enquiry Registered</h3>
                <p className="text-xs sm:text-sm text-[#525252] max-w-md mx-auto leading-relaxed">
                  Thank you for contacting HSMLE INDIA Corporation. Your enquiry has been recorded in the database under Reference ID:
                </p>
                <div className="font-mono text-base font-bold text-[#171717] bg-[#F5F4F0] border border-[#E5E5E5] py-2 px-4 rounded-md inline-block">
                  {successReference}
                </div>
                <p className="text-xs text-[#525252] pt-1">
                  Our Ghaziabad sales engineering team will review your specifications and contact you promptly.
                </p>
                <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
                  {whatsappNumber && (
                    <a
                      href={buildWhatsAppClickToChatUrl(whatsappNumber, successReference, submittedProduct)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-gold btn-sm"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Contact Us on WhatsApp</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setSuccessReference(null)}
                    className="btn btn-outline btn-sm"
                  >
                    Send Another Message
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <span className="eyebrow-gold">Technical Inquiry</span>
                  <h3 className="font-bold text-xl text-[#171717] mt-0.5">
                    Send a Direct Enquiry
                  </h3>
                  <p className="text-xs text-[#525252] mt-0.5">
                    Request machine configurations, pricing proposals, or schedule a technical consultation.
                  </p>
                </div>

                {errorMessage && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="font-semibold">{errorMessage}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="form-label">
                      Your Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Rajesh Sharma"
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
                      placeholder="e.g. Precision Components Ltd."
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="form-input focus:ring-[#E1C755] focus:border-[#E1C755]"
                    />
                  </div>

                  <div>
                    <label className="form-label">
                      Business Email *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="r.sharma@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="form-input focus:ring-[#E1C755] focus:border-[#E1C755]"
                    />
                  </div>

                  <div>
                    <label className="form-label">
                      Phone / Mobile *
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

                <div>
                  <label className="form-label">
                    Facility Location (City &amp; State)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Pune, Maharashtra / Ghaziabad, UP"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="form-input focus:ring-[#E1C755] focus:border-[#E1C755]"
                  />
                </div>

                <div>
                  <label className="form-label">
                    Equipment Requirement &amp; Testing Application *
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Describe testing machine required (e.g. Micro Vickers hardness tester, 270L salt spray chamber, abrasive cut-off machine) along with applicable standard (ASTM/ISO), sample size, and delivery timeline..."
                    value={productRequirement}
                    onChange={(e) => setProductRequirement(e.target.value)}
                    className="form-input focus:ring-[#E1C755] focus:border-[#E1C755]"
                  />
                </div>

                <div className="flex items-start space-x-2 pt-1">
                  <input
                    type="checkbox"
                    id="contact-whatsapp-consent"
                    checked={whatsappConsent}
                    onChange={(e) => setWhatsappConsent(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded text-[#171717] focus:ring-[#E1C755] border-[#E5E5E5]"
                  />
                  <label htmlFor="contact-whatsapp-consent" className="text-[11px] text-[#525252] leading-tight font-medium">
                    I agree to receive quotation updates, technical drawings, and enquiry confirmation via WhatsApp.
                  </label>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn-gold btn-lg w-full flex items-center justify-center space-x-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Submitting to Sales Desk...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Send Direct Enquiry</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Verified Map Coordinates Section */}
        <div className="bg-white border border-[#E5E5E5] rounded-xl p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-[#171717] flex items-center">
                <MapPin className="w-4 h-4 text-[#171717] mr-1.5" />
                <span>Verified GPS Location Coordinates</span>
              </h3>
              <p className="text-xs text-[#525252] mt-0.5">
                Latitude: 28.673204, Longitude: 77.474589 (Ansal Plaza-1, Chiranjeev Vihar, Ghaziabad, UP)
              </p>
            </div>
            <a
              href="https://www.google.com/maps?q=28.673204,77.474589"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-[#171717] hover:underline flex items-center self-start sm:self-auto"
            >
              <span>Open in Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5 ml-1" />
            </a>
          </div>

          {/* Interactive OpenStreetMap Embed */}
          <div className="h-72 w-full rounded-lg overflow-hidden border border-[#E5E5E5]">
            <iframe
              title="HSMLE INDIA Corporation Location"
              width="100%"
              height="100%"
              frameBorder="0"
              scrolling="no"
              src="https://www.openstreetmap.org/export/embed.html?bbox=77.460000%2C28.665000%2C77.490000%2C28.685000&amp;layer=mapnik&amp;marker=28.673204%2C77.474589"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
