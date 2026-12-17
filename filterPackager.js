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

// TODO: Vehicle Types must be handled seperately
const vehicleTypeMap = new Map();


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
accidentKindMap.set("crashKindOther",10);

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