// Maps for easier building of query to backend

const federalStatesMap = new Map();
federalStatesMap.set("Schleswig-Holstein", 1);
federalStatesMap.set("Hamburg", 2);
federalStatesMap.set("Niedersachsen",3);
federalStatesMap.set("Bremen",4);
federalStatesMap.set("Nordrhein-Westfalen",5);
federalStatesMap.set("Hessen",6);
federalStatesMap.set("Rheinland-Pfalz",7);
federalStatesMap.set("Baden-Württemberg",8);
federalStatesMap.set("Bayern",9);
federalStatesMap.set("Saarland",10);
federalStatesMap.set("Berlin",11);
federalStatesMap.set("Brandenburg",12);
federalStatesMap.set("Mecklenburg-Vorpommern",13);
federalStatesMap.set("Sachsen",14);
federalStatesMap.set("Sachsen-Anhalt",15);
federalStatesMap.set("Thüringen",16);

const vehicleTypeMap = new Map();
vehicleTypeMap.set(true, 1);
vehicleTypeMap.set(false, 0);

const lightConditionMap = new Map();
lightConditionMap.set("Daylight",0);
lightConditionMap.set("Twilight",1);
lightConditionMap.set("Darkness",2);

const accidentSeverityMap = new Map();
accidentSeverityMap.set("Deadly",1);
accidentSeverityMap.set("SeriousInjuries",2);
accidentSeverityMap.set("LightInjuries",3);

const accidentKindMap = new Map();
accidentKindMap.set("crashIdle",1);
accidentKindMap.set("crashKindActive",2);
accidentKindMap.set("crashKindSameDirection",3);
accidentKindMap.set("crashKindOppositeDirection",4);
accidentKindMap.set("crashKindCrossing",5);
accidentKindMap.set("crashKindPedestrian",6);
accidentKindMap.set("crashKindHurdle",7);
accidentKindMap.set("crashKindDeviateRight",8);
accidentKindMap.set("crashKindDeviateLeft",9);
accidentKindMap.set("crashKindOther",0);

const accidentTypeMap = new Map();
accidentTypeMap.set("drivingCrash",1);
accidentTypeMap.set("turnCrash",2);
accidentTypeMap.set("crossingCrash",3);
accidentTypeMap.set("crossingAccident",4);
accidentTypeMap.set("standingCrash",5);
accidentTypeMap.set("longitudinalCrash",6);
accidentTypeMap.set("otherCrash",7);

const roadConditionMap = new Map();
roadConditionMap.set("dry",0);
roadConditionMap.set("wet",1);
roadConditionMap.set("slippery",2);

const federalStateQuery =[];
const vehicleTypeQuery = new Map();
const lightConditionQuery = [];
const accidentSeverityQuery = [];
const accidentKindQuery = [];
const accidentTypeQuery = [];
const roadConditionQuery = [];



function convertToQueryNumbers(source, converter, target){

    target.length = 0;

    source.forEach(selectedItem => {
        target.push(converter.get(selectedItem));
    })
}

function convertVehicleTypeToQueryNumbers(source, converter, target){
    
    target.clear();

    source.forEach((value, key) => {
        if (value){
            target.set(key, converter.get(value));
        }
    });
}

function getFilterPackage(){

    convertToQueryNumbers(
        checkedFederalStates,
        federalStatesMap,
        federalStateQuery
    );

    convertVehicleTypeToQueryNumbers(
        checkedVehicleTypes,
        vehicleTypeMap,
        vehicleTypeQuery
    );

    convertToQueryNumbers(
        checkedLightConditions,
        lightConditionMap,
        lightConditionQuery
    );

    convertToQueryNumbers(
        checkedAccidentSeverities,
        accidentSeverityMap,
        accidentSeverityQuery
    );

    convertToQueryNumbers(
        checkedAccidentKinds,
        accidentKindMap,
        accidentKindQuery
    );

    convertToQueryNumbers(
        checkedAccidentTypes,
        accidentTypeMap,
        accidentTypeQuery
    );

    convertToQueryNumbers(
        checkedRoadConditions,
        roadConditionMap,
        roadConditionQuery
    );

    // Debug
    document.getElementById("filterPackageDebug").textContent =
        JSON.stringify({
            federalStates: federalStateQuery,
            vehicleTypes: Object.fromEntries(vehicleTypeQuery),
            lightConditions: lightConditionQuery,
            accidentSeverities: accidentSeverityQuery,
            accidentKinds: accidentKindQuery,
            accidentTypes: accidentTypeQuery,
            roadConditions: roadConditionQuery
        }, null, 2);
}

function buildAccidentFilters() {
    getFilterPackage(); // refreshes the query arrays

    const filters = {};

    if (federalStateQuery.length)      filters.ULAND      = federalStateQuery.flatMap(
        code => [...new Set([String(code), String(code).padStart(2, "0")])]); // "8" und "08"
    if (lightConditionQuery.length)    filters.ULICHTVERH = lightConditionQuery.map(String);
    if (accidentSeverityQuery.length)  filters.UKATEGORIE = accidentSeverityQuery.map(String);
    if (accidentKindQuery.length)      filters.UART       = accidentKindQuery.map(String);
    if (accidentTypeQuery.length)      filters.UTYP1      = accidentTypeQuery.map(String);
    if (roadConditionQuery.length)     filters.USTRZUSTAND = roadConditionQuery.map(String);

    // Vehicle types are stored as ISTRAD/ISTPKW/ISTFUSS/ISTKRAD/ISTGKFZ/ISTSONSTIGE = "0"/"1"
    const vehicleColumns = {
        ByFoot: "ISTFUSS", Bike: "ISTRAD", PKW: "ISTPKW",
        Krad: "ISTKRAD", Gkfz: "ISTGKFZ", vehicleOther: "ISTSONSTIGE"
    };
    for (const [name, column] of Object.entries(vehicleColumns)) {
        if (checkedVehicleTypes.get(name)) {
            (filters[column] ??= []).push("1");
        }
    }

    return filters;
}