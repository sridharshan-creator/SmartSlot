"""Shared controlled business categories for registration and administration."""
CATEGORIES = (
    "Clinic", "Salon", "Repair", "Tutor", "Fitness", "Automobile", "Photography",
    "Veterinary", "Legal", "Home Services", "Beauty & Spa", "Consulting",
    "Event Services", "Other",
)

ALIASES = {
    "medical": "Clinic", "healthcare": "Clinic", "health care": "Clinic",
    "hospital": "Clinic", "dental": "Clinic", "dental clinic": "Clinic",
    "medical clinic": "Clinic", "clinics": "Clinic",
    "beauty salon": "Salon", "hair salon": "Salon", "salons": "Salon",
    "mobile repair": "Repair", "computer repair": "Repair", "electronics repair": "Repair",
    "education": "Tutor", "tuition": "Tutor", "tutoring": "Tutor",
    "gym": "Fitness", "yoga": "Fitness", "auto repair": "Automobile",
    "vehicle service": "Automobile", "mechanic": "Automobile",
}

def canonical_category(value):
    if not isinstance(value, str):
        return None
    key = " ".join(value.split()).casefold()
    return next((c for c in CATEGORIES if c.casefold() == key), ALIASES.get(key))
