import datetime
import re
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator

# Specs
class SpecItem(BaseModel):
    label: str = Field(..., min_length=1, max_length=200)
    value: str = Field(..., min_length=1, max_length=2000)

# Product Schemas
class ProductBase(BaseModel):
    slug: str
    name: str
    model_number: Optional[str] = None
    category_slug: str
    short_description: Optional[str] = None
    description_html: Optional[str] = None
    specs: List[SpecItem] = []
    images: List[str] = []
    brochures: List[str] = []
    videos: List[str] = []
    price: Optional[float] = None
    price_unit: Optional[str] = "Piece"
    price_approved: Optional[bool] = False
    moq: Optional[str] = None
    source_urls: List[str] = []
    verification_status: Optional[str] = "source_verified"
    is_featured: Optional[bool] = False
    is_active: Optional[bool] = True

class ProductDetail(ProductBase):
    id: int
    created_at: datetime.datetime

    class Config:
        from_attributes = True

class ProductCard(BaseModel):
    id: int
    slug: str
    name: str
    model_number: Optional[str] = None
    category_slug: str
    short_description: Optional[str] = None
    specs: List[SpecItem] = []
    images: List[str] = []
    price: Optional[float] = None
    price_unit: Optional[str] = "Piece"
    price_approved: Optional[bool] = False
    is_featured: Optional[bool] = False

    class Config:
        from_attributes = True

# Category Schemas
class CategorySchema(BaseModel):
    id: int
    slug: str
    name: str
    parent_group_slug: Optional[str] = None
    product_count: int = 0

    class Config:
        from_attributes = True

class CategoryGroupSchema(BaseModel):
    id: int
    slug: str
    name: str
    description: Optional[str] = None
    categories: List[CategorySchema] = []

    class Config:
        from_attributes = True

# Customer Schemas
class CustomerOut(BaseModel):
    id: int
    full_name: str
    company_name: Optional[str] = None
    business_email: str
    mobile_number: str
    created_at: datetime.datetime

    class Config:
        from_attributes = True

# Notification Record Schema
class NotificationRecordOut(BaseModel):
    id: int
    channel: str
    recipient: str
    status: str
    provider_message_id: Optional[str] = None
    error_summary: Optional[str] = None
    created_at: datetime.datetime
    sent_at: Optional[datetime.datetime] = None

    class Config:
        from_attributes = True

# RFQ Items
class RFQItemCreate(BaseModel):
    product_slug: Optional[str] = Field(None, max_length=200)
    product_id: Optional[int] = None
    product_name: Optional[str] = Field(None, max_length=200)
    model_number: Optional[str] = Field(None, max_length=200)
    quantity: int = Field(1, ge=1, le=1000)
    target_specs: Optional[str] = Field(None, max_length=2000)

class RFQItemOut(BaseModel):
    id: int
    product_id: Optional[int] = None
    product_slug: Optional[str] = None
    product_name: str
    model_or_variant: Optional[str] = None
    quantity: int = 1
    item_requirements: Optional[str] = None

    class Config:
        from_attributes = True

# RFQ Submission Schemas
class RFQCreate(BaseModel):
    customer_name: str = Field(..., min_length=2, max_length=150)
    company_name: Optional[str] = Field(None, max_length=150)
    email: str = Field(..., min_length=5, max_length=150)
    phone: str = Field(..., min_length=7, max_length=30)
    city: Optional[str] = Field(None, max_length=100)
    state: Optional[str] = Field(None, max_length=100)
    application_notes: Optional[str] = Field(None, max_length=5000)
    consent: bool = True
    whatsapp_consent: Optional[bool] = False
    items: List[RFQItemCreate] = Field(..., min_length=1, max_length=20)

    @field_validator("email")
    def validate_email_format(cls, v: str):
        v = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", v):
            raise ValueError("Please provide a valid business email address.")
        return v

    @field_validator("phone")
    def validate_phone_format(cls, v: str):
        digits = re.sub(r"\D", "", v)
        if len(digits) < 7:
            raise ValueError("Phone number must contain at least 7 digits.")
        return v.strip()

    @field_validator("consent")
    def validate_consent(cls, v: bool):
        if not v:
            raise ValueError("Customer consent is required to process quotation requests.")
        return v

class RFQResponse(BaseModel):
    id: int
    enquiry_reference: str
    customer: CustomerOut
    whatsapp_consent: Optional[bool] = False
    delivery_city: Optional[str] = None
    delivery_state: Optional[str] = None
    technical_requirements: Optional[str] = None
    status: str
    priority: str
    assigned_to: Optional[str] = None
    internal_notes: Optional[str] = None
    created_at: datetime.datetime
    items: List[RFQItemOut] = []
    notifications: List[NotificationRecordOut] = []

    class Config:
        from_attributes = True

class RFQStatusUpdate(BaseModel):
    status: Optional[str] = Field(None, max_length=40)
    priority: Optional[str] = Field(None, max_length=20)
    assigned_to: Optional[str] = Field(None, max_length=120)
    internal_notes: Optional[str] = Field(None, max_length=5000)

# Admin Schemas
class AdminLoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=80)
    password: str = Field(..., min_length=1, max_length=256)

class AdminLoginResponse(BaseModel):
    token: str
    username: str
    full_name: str
    role: str

class ProductUpdate(BaseModel):
    name: Optional[str] = Field(None, max_length=200)
    model_number: Optional[str] = Field(None, max_length=200)
    category_slug: Optional[str] = Field(None, max_length=120)
    short_description: Optional[str] = Field(None, max_length=1000)
    price: Optional[float] = None
    price_approved: Optional[bool] = None
    is_featured: Optional[bool] = None
    is_active: Optional[bool] = None
    specs: Optional[List[SpecItem]] = Field(None, max_length=100)

# Comparison Schema
class CompareRequest(BaseModel):
    slugs: List[str] = Field(..., min_length=2, max_length=4)

    @field_validator("slugs")
    def validate_slugs(cls, values: List[str]):
        cleaned = [value.strip() for value in values]
        if any(not value or len(value) > 200 for value in cleaned):
            raise ValueError("Each comparison product slug must be between 1 and 200 characters.")
        if len(set(cleaned)) != len(cleaned):
            raise ValueError("Comparison products must be unique.")
        return cleaned

# AI Assistant Schema
class AssistantMessage(BaseModel):
    role: str = Field(..., min_length=1, max_length=20)
    content: str = Field(..., min_length=1, max_length=4000)

class AssistantRequest(BaseModel):
    messages: List[AssistantMessage] = Field(..., max_length=20)
