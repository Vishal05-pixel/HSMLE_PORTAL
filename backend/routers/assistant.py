import re
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import or_

from backend.database import get_db
from backend.models import Product, Category
from backend.schemas import AssistantRequest

router = APIRouter(prefix="/api/assistant", tags=["Assistant"])

@router.post("/chat")
def assistant_chat(payload: AssistantRequest, db: Session = Depends(get_db)):
    if not payload.messages:
        return {"reply": "Hello! I am the HSMLE Technical Metrology Assistant. How can I help you choose the right industrial testing or measurement equipment today?"}

    last_user_msg = payload.messages[-1].content.strip()
    query_lower = last_user_msg.lower()

    # Rule 1: Salt spray / Corrosion chambers
    if any(k in query_lower for k in ["salt spray", "corrosion", "cass", "astm b117", "fog chamber"]):
        products = db.query(Product).filter(Product.category_slug == "salt-spray-chambers").limit(3).all()
        prod_list = "\n".join([f"• **{p.name}** {f'(Model: {p.model_number})' if p.model_number else ''}" for p in products])
        reply = (
            f"HSMLE India manufactures and supplies specialized **Salt Spray Test Chambers** compliant with ASTM B117, ISO 9227, and JIS Z 2371 corrosion standards.\n\n"
            f"Available capacities range from **108 Liters, 270 Liters, 480 Liters, to 800 Liters** with digital temperature controllers, saturated air barrels, and corrosion-resistant FRP construction.\n\n"
            f"**Recommended Machines:**\n{prod_list}\n\n"
            f"Would you like to add one of these capacities to your Quotation Basket or review the technical datasheet?"
        )
        return {
            "reply": reply,
            "suggested_products": [{"slug": p.slug, "name": p.name} for p in products]
        }

    # Rule 2: Hardness Testers (Micro Vickers, Vickers, Rockwell, Brinell)
    if any(k in query_lower for k in ["hardness", "vickers", "rockwell", "brinell", "hrc", "hv", "hb", "indentation"]):
        cat_filter = None
        if "micro" in query_lower or "hv" in query_lower:
            cat_filter = "micro-vickers-hardness-testers"
            standard_info = "Ideal for precision case depth, thin foils, coatings, and heat-treated microstructures (loads from 10gf to 1kgf)."
        elif "rockwell" in query_lower or "hrc" in query_lower:
            cat_filter = "rockwell-hardness-testers"
            standard_info = "Standard Rockwell & Rockwell Cum Brinell testers for heat treatment shops, forging plants, and raw material incoming inspection."
        elif "brinell" in query_lower or "cast" in query_lower:
            cat_filter = "brinell-hardness-testers"
            standard_info = "Engineered for cast iron, forged billets, and coarse grained metallurgical specimens using heavy test loads up to 3000 kgf."
        else:
            cat_filter = "vickers-hardness-testers"
            standard_info = "Versatile Vickers hardness testers with optical measurement and optional auto-turret CCD video systems."

        products = db.query(Product).filter(Product.category_slug == cat_filter).limit(3).all()
        prod_list = "\n".join([f"• **{p.name}** {f'(Model: {p.model_number})' if p.model_number else ''}" for p in products])
        reply = (
            f"HSMLE India Corporation provides high-precision **Hardness Testers** with ISO 9001:2015 certified calibration.\n\n"
            f"{standard_info}\n\n"
            f"**Recommended Verified Models:**\n{prod_list}\n\n"
            f"You can explore full test load ranges and motorized turret options on our catalogue, or click 'Request a Quote' for an official commercial proposal."
        )
        return {
            "reply": reply,
            "suggested_products": [{"slug": p.slug, "name": p.name} for p in products]
        }

    # Rule 3: Metallography (Cutting, Polishing, Grinding, Mounting)
    if any(k in query_lower for k in ["cutting", "cut-off", "abrasive", "polish", "grinder", "spectro", "mounting", "disc"]):
        products = db.query(Product).filter(
            Product.category_slug.in_(["abrasive-cutting-machines", "polishing-machines", "spectro-polishing-machines", "belt-grinders"])
        ).limit(3).all()
        prod_list = "\n".join([f"• **{p.name}** {f'(Model: {p.model_number})' if p.model_number else ''}" for p in products])
        reply = (
            f"For metallurgical specimen preparation, HSMLE offers a comprehensive lineup of **Heavy-Duty Cut-Off Machines, Variable Speed Polishing Tables, and Spectro Polishers**.\n\n"
            f"Features include high-torque drive motors, recirculating coolant systems, rigid cast bodies to avoid sample burning, and single/double disc configurations.\n\n"
            f"**Key Machines:**\n{prod_list}\n\n"
            f"Tell me your sample diameter or material type to narrow down the optimal cutting blade and motor rating."
        )
        return {
            "reply": reply,
            "suggested_products": [{"slug": p.slug, "name": p.name} for p in products]
        }

    # Rule 4: Optical & Vision Measurement (Profile Projector, VMM, Microscope)
    if any(k in query_lower for k in ["projector", "profile", "vision", "vmm", "microscope", "optical", "magnification"]):
        products = db.query(Product).filter(
            Product.category_slug.in_(["profile-projectors", "vision-measuring-machines", "metallurgical-microscopes", "stereo-microscopes"])
        ).limit(3).all()
        prod_list = "\n".join([f"• **{p.name}** {f'(Model: {p.model_number})' if p.model_number else ''}" for p in products])
        reply = (
            f"HSMLE dimensional metrology instruments include **Optical Profile Projectors, CNC/Manual Vision Measuring Machines (VMM), and Metallurgical Microscopes**.\n\n"
            f"Equipped with precision glass scales, digital readouts (DRO), high-resolution CCD cameras, and geometric measurement software for non-contact 2D/3D inspection.\n\n"
            f"**Verified Models:**\n{prod_list}\n\n"
            f"Would you like to compare specifications or submit an RFQ?"
        )
        return {
            "reply": reply,
            "suggested_products": [{"slug": p.slug, "name": p.name} for p in products]
        }

    # Rule 5: Generic Search across products
    words = re.findall(r"\w+", query_lower)
    search_terms = [w for w in words if len(w) > 3 and w not in ["what", "have", "want", "need", "give", "tell", "price", "machine", "please"]]
    matched = []
    if search_terms:
        for t in search_terms[:2]:
            found = db.query(Product).filter(
                or_(Product.name.ilike(f"%{t}%"), Product.short_description.ilike(f"%{t}%"))
            ).limit(3).all()
            for f in found:
                if f not in matched:
                    matched.append(f)

    if matched:
        prod_list = "\n".join([f"• **{p.name}** ({p.category_slug})" for p in matched[:4]])
        reply = (
            f"Based on your query, here are the matching instruments from our verified HSMLE catalogue:\n\n"
            f"{prod_list}\n\n"
            f"For customized test parameters, pricing, or NABL certification inquiries, please submit a quotation request or contact our Ghaziabad sales desk at **0120-4017357** / **+91 7065367774**."
        )
        return {
            "reply": reply,
            "suggested_products": [{"slug": p.slug, "name": p.name} for p in matched[:4]]
        }

    # Fallback
    return {
        "reply": (
            "Thank you for contacting HSMLE India Corporation. We are an ISO 9001:2015 certified manufacturer & distributor of testing instruments, hardness testers, metallography systems, and optical metrology.\n\n"
            "You can ask me about:\n"
            "• **Hardness Testing** (Micro Vickers, Rockwell, Brinell)\n"
            "• **Corrosion Chambers** (Salt Spray 108L–800L)\n"
            "• **Sample Prep** (Cut-off machines, Disc Polishers, Belt Grinders)\n"
            "• **Optical Metrology** (Profile Projectors, Vision Measuring Machines)\n\n"
            "You can also use the search bar above or submit your requirements directly to our sales engineering team via the 'Request a Quote' button."
        ),
        "suggested_products": []
    }
