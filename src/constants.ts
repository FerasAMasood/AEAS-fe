export const categories:{[key:string]:Array<string>} = {
    "lighting": ["Led", "Florasnt", "CFL", "Incandescent", "Halogen", "Mercury Vapor", "sodium (HPS) lamps"],
    "air_condition": ["Split condition", "Central conditioning"],
    "heating": ["Electrical heater", "Heat pump", "central heating"],
    "fans": ["Fan"],
    "electrical_appliances": ["Television", "Ref", "Freezer", "Radio", "PC"],
}
export const categoriesNames:{[key:string]:string} = {
    "lighting": "Lighting",
    "air_condition": "Air conditioning",
    "heating": "Heating",
    "fans": "Fans",
    "electrical_appliances": "Electric Appliances",
}

export const categoriesDetails:{[key:string]:Array<string>} = {
    "lighting": ["Number of lights", "Rated Power", "Operation time", "notes"],
    "air_condition":  ["Rated Power", "Operation time"],
    "heating":  ["Rated Power", "Operation time"],
    "fans":  ["Rated Power", "Operation time"],
    "electrical_appliances":  ["Rated Power", "Operation time"],
}

