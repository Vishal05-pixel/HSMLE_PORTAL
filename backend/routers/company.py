from fastapi import APIRouter
from backend.config import company_config, reload_settings

router = APIRouter(prefix="/api/company", tags=["Company"])

@router.get("/info")
def get_company_info():
    current_settings = reload_settings()
    return {
        "name": company_config.COMPANY_NAME,
        "legal_status": company_config.LEGAL_STATUS,
        "founded_year": company_config.FOUNDED_YEAR,
        "gstin": company_config.GSTIN,
        "office_address": company_config.OFFICE_ADDRESS,
        "factory_address": company_config.FACTORY_ADDRESS,
        "primary_phone": company_config.PRIMARY_PHONE,
        "landline_phone": company_config.LANDLINE_PHONE,
        "whatsapp_number": current_settings.whatsapp_click_to_chat_number,
        "official_email": company_config.OFFICIAL_EMAIL,
        "sales_email": company_config.SALES_EMAIL,
        "primary_domain": company_config.PRIMARY_DOMAIN,
        "secondary_domain": company_config.SECONDARY_DOMAIN,
        "geo": {
            "latitude": company_config.LATITUDE,
            "longitude": company_config.LONGITUDE
        },
        "verified_ratings": company_config.VERIFIED_RATINGS,
        "discrepancy_audit": company_config.DISCREPANCY_AUDIT
    }
