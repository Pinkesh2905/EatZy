// Adds the new fields (veg flag, menu category, kitchen description) to data created by the
// old seed script. Only fills fields that are empty; deletes and overwrites nothing.
const mongoose = require('mongoose');
const Restaurant = require('../models/Restaurant');
const Menu = require('../models/Menu');
const { loadEnv } = require('../config/env');

const DISHES = {
    "Beef Wellington": [
        false,
        "Mains"
    ],
    "Pan-Seared Scallops": [
        false,
        "Starters"
    ],
    "Truffle Mac & Cheese": [
        true,
        "Mains"
    ],
    "Butter Chicken Masala": [
        false,
        "Mains"
    ],
    "Garlic Butter Naan": [
        true,
        "Breads"
    ],
    "Paneer Tikka": [
        true,
        "Starters"
    ],
    "Margherita Pizza 12\"": [
        true,
        "Pizza"
    ],
    "Pepperoni Paradise 12\"": [
        false,
        "Pizza"
    ],
    "Spaghetti Carbonara": [
        false,
        "Pasta"
    ],
    "Carnitas Street Tacos (3x)": [
        false,
        "Tacos"
    ],
    "Massive California Burrito": [
        false,
        "Mains"
    ],
    "Fresh Guacamole & Chips": [
        true,
        "Starters"
    ],
    "Spicy Tuna Roll (8 pcs)": [
        false,
        "Sushi"
    ],
    "Salmon Sashimi (6 pcs)": [
        false,
        "Sushi"
    ],
    "Dragon Roll": [
        false,
        "Sushi"
    ],
    "Homestyle Meatloaf": [
        false,
        "Mains"
    ],
    "Chicken Noodle Soup": [
        false,
        "Soups"
    ],
    "Hand-Rolled Gnocchi": [
        true,
        "Pasta"
    ],
    "Layered Meat Lasagna": [
        false,
        "Pasta"
    ],
    "Chole Bhature (2 pcs)": [
        true,
        "Mains"
    ],
    "Aloo Tikki Chaat": [
        true,
        "Snacks"
    ],
    "Dal Makhani Combo": [
        true,
        "Combos"
    ],
    "Stuffed Gobi Paratha": [
        true,
        "Breads"
    ],
    "Vegan Chocolate Fudge Cake": [
        true,
        "Desserts"
    ],
    "Gluten-Free Banana Bread": [
        true,
        "Desserts"
    ]
};
const KITCHENS = {
    "Ember & Oak Grill": ["Steaks, seared seafood and a very serious mac and cheese.", 45],
    "Saffron Handi": ["Tandoor, slow-cooked gravies and breads pulled hot.", 35],
    "Hells Kitchen Grill": [
        "Steaks, seared seafood and a very serious mac and cheese.",
        45
    ],
    "Khazana Indian Spice": [
        "Tandoor, slow-cooked gravies and breads pulled hot.",
        35
    ],
    "Luigis Authentic Pizza": [
        "Stone-baked pizza and Roman pasta.",
        30
    ],
    "Taco Maria Authentic": [
        "Street tacos, big burritos, guacamole made to order.",
        30
    ],
    "Hiro Sushi Bar": [
        "Rolls and sashimi, cut when you order.",
        40
    ],
    "Mary's Comfort Food": [
        "Sunday-lunch plates and soup that fixes things.",
        40
    ],
    "Grandma Rosa's Pastas": [
        "Gnocchi rolled by hand each morning.",
        45
    ],
    "Bhaiya Ji Ki Rasoi": [
        "Chole bhature and chaat, the way the lane does it.",
        25
    ],
    "Mrs Sharma's Tiffin": [
        "Home-style North Indian tiffins, light on oil.",
        30
    ],
    "Jane's Healthy Bakes": [
        "Small-batch vegan and gluten-free bakes.",
        35
    ]
};

async function run() {
    loadEnv();
    await mongoose.connect(process.env.MONGO_URI);
    let changed = 0;
    for (const [dishName, [isVeg, category]] of Object.entries(DISHES)) {
        const veg = await Menu.collection.updateMany({ dishName, isVeg: { $exists: false } }, { $set: { isVeg } });
        const cat = await Menu.collection.updateMany({ dishName, category: { $exists: false } }, { $set: { category } });
        changed += veg.modifiedCount + cat.modifiedCount;
    }
    for (const [name, [description, deliveryMinutes]] of Object.entries(KITCHENS)) {
        const done = await Restaurant.collection.updateMany({ name, description: { $exists: false } }, { $set: { description, deliveryMinutes } });
        changed += done.modifiedCount;
    }
    console.log(`Updated ${changed} fields.`);
    await mongoose.disconnect();
}

run().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
