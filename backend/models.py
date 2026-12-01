import datetime
from sqlalchemy import Column, Integer, String, Text, Float, Boolean, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship
from backend.database import Base

class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False, index=True)
    company_name = Column(String(150), nullable=True)
    business_email = Column(String(150), nullable=False, index=True)
    mobile_number = Column(String(50), nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    rfqs = relationship("RFQSubmission", back_populates="customer", cascade="all, delete-orphan")


class CategoryGroup(Base):
    __tablename__ = "category_groups"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(100), unique=True, index=True, nullable=False)
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)

    categories = relationship("Category", back_populates="group", cascade="all, delete-orphan")


class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(100), unique=True, index=True, nullable=False)
    name = Column(String(150), nullable=False)
    parent_group_slug = Column(String(100), ForeignKey("category_groups.slug"), nullable=True)
    product_count = Column(Integer, default=0)

    group = relationship("CategoryGroup", back_populates="categories")
    products = relationship("Product", back_populates="category_rel", cascade="all, delete-orphan")


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(150), unique=True, index=True, nullable=False)
    name = Column(String(255), nullable=False, index=True)
    model_number = Column(String(100), nullable=True, index=True)
    category_slug = Column(String(100), ForeignKey("categories.slug"), nullable=False, index=True)
    short_description = Column(Text, nullable=True)
    description_html = Column(Text, nullable=True)
    specs = Column(JSON, default=list)            # list of {label: str, value: str}
    images = Column(JSON, default=list)           # list of URL strings
    brochures = Column(JSON, default=list)        # list of brochure URL strings
    videos = Column(JSON, default=list)           # list of video URLs
    price = Column(Float, nullable=True)
    price_unit = Column(String(50), default="Piece")
    price_approved = Column(Boolean, default=False)
    moq = Column(String(50), nullable=True)
    source_urls = Column(JSON, default=list)
    verification_status = Column(String(50), default="source_verified")
    is_featured = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    category_rel = relationship("Category", back_populates="products")
    rfq_items = relationship("RFQItem", back_populates="product_rel")


class RFQSubmission(Base):
    __tablename__ = "rfq_submissions"

    id = Column(Integer, primary_key=True, index=True)
    enquiry_reference = Column(String(50), unique=True, index=True, nullable=False)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=False)
    delivery_city = Column(String(100), nullable=True)
    delivery_state = Column(String(100), nullable=True)
    technical_requirements = Column(Text, nullable=True)
    consent_record = Column(Boolean, default=True)
    whatsapp_consent = Column(Boolean, default=False, nullable=True)
    status = Column(String(50), default="New", index=True)  # New, Under Review, Contacted, Quotation Sent, Negotiation, Converted, Closed
    priority = Column(String(20), default="Normal")         # Low, Normal, High, Urgent
    assigned_to = Column(String(100), nullable=True)
    internal_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    customer = relationship("Customer", back_populates="rfqs")
    items = relationship("RFQItem", back_populates="rfq", cascade="all, delete-orphan")
    notifications = relationship("NotificationRecord", back_populates="rfq", cascade="all, delete-orphan")


class RFQItem(Base):
    __tablename__ = "rfq_items"

    id = Column(Integer, primary_key=True, index=True)
    rfq_id = Column(Integer, ForeignKey("rfq_submissions.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=True)
    product_slug = Column(String(150), nullable=True)
    product_name = Column(String(255), nullable=False)
    model_or_variant = Column(String(100), nullable=True)
    quantity = Column(Integer, default=1)
    item_requirements = Column(Text, nullable=True)

    rfq = relationship("RFQSubmission", back_populates="items")
    product_rel = relationship("Product", back_populates="rfq_items")


class NotificationRecord(Base):
    __tablename__ = "notification_records"

    id = Column(Integer, primary_key=True, index=True)
    rfq_id = Column(Integer, ForeignKey("rfq_submissions.id"), nullable=False)
    channel = Column(String(30), nullable=False) # 'email', 'whatsapp', 'sms'
    recipient = Column(String(150), nullable=False)
    status = Column(String(50), nullable=False)  # 'sent', 'queued', 'failed', 'awaiting_credentials'
    provider_message_id = Column(String(150), nullable=True)
    error_summary = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    sent_at = Column(DateTime, nullable=True)

    rfq = relationship("RFQSubmission", back_populates="notifications")


class AdminUser(Base):
    __tablename__ = "admin_users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(100), nullable=True)
    role = Column(String(50), default="admin") # admin, sales, viewer
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
