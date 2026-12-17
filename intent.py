"""Resolve food terms from the live campus vocabulary before ranking."""

import re
from difflib import get_close_matches

aliases = {
    "राजमा": "rajma",
    "छोले": "chole",
    "भटूरे": "bhature",
    "इडली": "idli",
    "सांभर": "sambar",
    "रोल": "roll",
    "पाव": "pav",
    "भाजी": "bhaji",
    "सलाद": "salad",
    "लस्सी": "lassi",
    "आइसक्रीम": "ice cream",
    "चॉकलेट": "chocolate",
    "फ्राइज": "fries",
    "शेक": "shake",
    "मसाला": "masala",
    "वेज": "veg",
    "नॉनवेज": "nonveg",
    "आलू": "aloo",
    "बिरियानी": "biryani",
    "पीजा": "pizza",
    "पिज्ज़ा": "pizza",
    "पिज़्जा": "pizza",
    "मोमोस": "momos",
    "दोसाः": "dosa",
    "पास्ता": "pasta",
    "सस्ता": "cheap",
    "रोटी": "roti",
    "पुलाव": "pulao",
    "शाही": "shahi",
    "कड़ाही": "kadai",
    "चीज़": "cheese",
    "सब्ज़ी": "curry",
    "तंदूरी": "tandoori",
    "चाट": "chaat",
    "कचौरी": "kachori",
    "चाइनीज़": "chinese",
    "नॉन वेज": "nonveg",
    "स्वस्थ": "healthy",
    "दही": "curd",
    "फ्रूट": "fruit",
    "हेल्दी": "healthy",
    "प्रोटीन": "protein",
    "drink": "beverages",
    "drinks": "beverages",
    "dessert": "desserts",
    "healthy": "healthy",
    "panir": "paneer",
    "momoz": "momos",
    "biryani": "biryani",
    "tiffin": "tiffin",
    "सुशी": "sushi",
    "सैंडविच": "sandwich",
    "कोल्ड कॉफी": "cold coffee",
    "पिज़्ज़ा": "pizza",
    "पिज्जा": "pizza",
    "बर्गर": "burger",
    "मोमोज": "momos",
    "मोमो": "momos",
    "पनीर": "paneer",
    "सब्जी": "curry",
    "बिरयानी": "biryani",
    "चिकन": "chicken",
    "अंडा": "egg",
    "चावल": "rice",
    "दाल": "dal",
    "चाय": "chai",
    "डोसा": "dosa",
    "नूडल्स": "noodles",
    "शाकाहारी": "veg",
    "मांसाहारी": "nonveg",
    "सस्ती": "cheap",
    "तीखा": "spicy",
    "चाइनीज": "chinese",
    "बजट": "budget",
    "थाली": "thali",
    "पराठा": "paratha",
    "समोसा": "samosa",
    "कॉफी": "coffee",
    "pizzas": "pizza",
    "burgers": "burger",
    "momo": "momos",
    "dumplings": "momos",
    "chawal": "rice",
    "anda": "egg",
    "sabzi": "curry",
    "sabji": "curry",
    "teekha": "spicy",
    "sasta": "cheap",
    "shakahari": "veg",
    "vegetarian": "veg",
    "pizzza": "pizza",
    "momos": "momos",
    "cheaper": "cheapest",
    "saste": "cheap",
    "chips": "fries",
    "curd": "curd",
    "chowmein": "noodles",
    "panner": "paneer",
    "biriyani": "biryani",
}
ignore = {
    "i",
    "i'm",
    "i'd",
    "like",
    "want",
    "need",
    "lunch",
    "breakfast",
    "dinner",
    "snacks",
    "snack",
    "some",
    "please",
    "show",
    "me",
    "get",
    "find",
    "have",
    "for",
    "the",
    "next",
    "available",
    "under",
    "in",
    "on",
    "and",
    "to",
    "a",
    "an",
    "rs",
    "rupees",
    "budget",
    "of",
    "near",
    "my",
    "hostel",
    "food",
    "meal",
    "meals",
    "suggest",
    "high",
    "protein",
    "something",
    "anything",
    "eat",
    "only",
    "veg",
    "nonveg",
    "low",
    "cost",
    "less",
    "than",
    "cheap",
    "cheapest",
    "affordable",
    "pool",
    "pools",
    "campus",
    "save",
    "savings",
    "can",
    "which",
    "money",
    "most",
    "best",
    "delivery",
    "fees",
    "deal",
    "deals",
    "offer",
    "offers",
    "discount",
    "discounts",
    "daily",
    "people",
    "friends",
    "days",
    "day",
    "person",
    "per",
    "group",
    "log",
    "din",
    "dost",
    "night",
    "raat",
    "mujhe",
    "muje",
    "khana",
    "khane",
    "hai",
    "hain",
    "chahiye",
    "chahie",
    "dikhao",
    "mein",
    "ka",
    "ki",
    "ke",
    "se",
    "kam",
    "do",
    "aur",
    "karo",
    "batao",
    "wala",
    "what",
    "is",
    "are",
    "there",
    "any",
    "recommend",
    "give",
    "order",
    "craving",
    "below",
    "within",
    "other",
    "options",
    "now",
    "more",
    "with",
    "without",
    "just",
    "instead",
    "also",
    "from",
    "at",
    "four",
    "five",
    "seven",
    "one",
    "two",
    "three",
    "six",
    "today",
    "price",
    "you",
    "looking",
    "could",
    "would",
    "us",
    "spicy",
}


hindi_keys = sorted([k for k in aliases if ord(k[0]) > 127], key=len, reverse=True)


def words(t):
    t = re.sub(r"non[ -]?veg(?:etarian)?", "nonveg", t.lower())
    for k in hindi_keys:
        v = aliases[k]
        if ord(k[0]) > 127:
            t = t.replace(k, " " + v + " ")
    return [aliases.get(x, x) for x in re.findall("[a-z]+", t)]


def resolve(history, docs):
    vocab = set().union(*docs.values())
    terms = []
    context = []
    for message in history:
        tokens = words(message)
        query = []
        for w in tokens:
            if (
                w in ignore
                or w
                in {
                    "rupaye",
                    "sau",
                    "rupee",
                    "hundred",
                    "person",
                    "persons",
                    "friend",
                    "less",
                    "mein",
                    "for",
                    "day",
                    "please",
                    "show",
                    "than",
                    "rupees",
                    "wanna",
                    "only",
                    "item",
                    "lo",
                    "some",
                    "give",
                    "dikhana",
                    "dikhao",
                    "chahिये",
                    "chahie",
                    "chahta",
                    "hun",
                }
                or len(w) < 3
            ):
                continue
            hit = (
                get_close_matches(w, vocab, 1, 0.74)
                if w not in vocab and len(w) >= 4
                else []
            )
            query.append(hit[0] if hit else w)
        if (
            not query
            and re.search(
                r"lunch|breakfast|dinner|खाना चाहिए|food for|next .*days|which campus pool",
                message.lower(),
            )
            and not re.search(r"only|cheaper", message.lower())
        ):
            terms = []
            context = []
        if query and not re.search(r"only|also|with |भी", message.lower()):
            terms = []
            context = []
        terms.extend(query)
        context.append(message)
    return set(terms), " ".join(context).lower(), " ".join(words(" ".join(context)))


def allowance(text):
    """Parse amounts separately from group size, duration and dish quantities."""
    text = (
        text.lower()
        .translate(str.maketrans("०१२३४५६७८९", "0123456789"))
        .replace(",", "")
    )
    for word, value in {
        "one": 1,
        "two": 2,
        "three": 3,
        "four": 4,
        "five": 5,
        "six": 6,
        "seven": 7,
        "teen": 3,
        "sau": 100,
        "hundred": 100,
        "सौ": 100,
        "दो": 2,
        "तीन": 3,
        "चार": 4,
        "पांच": 5,
        "पाँच": 5,
        "सात": 7,
    }.items():
        text = re.sub(r"(?<!\w)" + word + r"(?!\w)", str(value), text)

    def separate(text, pattern):
        matches = re.findall(pattern, text)
        return re.sub(pattern, " ", text), max(1, int(matches[-1])) if matches else 1

    text, people = separate(
        text, r"(\d+)\s*(?:friends?|persons?|people|दोस्त|लोग|log|dost)"
    )
    text, days = separate(text, r"(\d+)\s*(?:days?|दिन|din)")
    pattern = r"(?:₹|rs\.?|under|below|within|budget(?: of)?|less than|पास)\s*(\d+)|(\d+)\s*(?:rupees?|rupaye|rs\b|रुप|रूप|के अंदर|से कम|mein|में)"
    hits = re.findall(pattern, text)
    amount = int("".join(hits[-1])) if hits else None
    if amount is None and re.fullmatch(r"\s*\d+\s*", text):
        amount = int(text)
    return amount, people, days
