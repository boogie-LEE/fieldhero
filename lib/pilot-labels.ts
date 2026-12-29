export const presets={
 service:{name:"Service business",jobs:"Jobs",one:"job",customers:"Customers",stock:"Inventory",units:["each","kg","litres","boxes","metres","hours"],categories:["Parts","Consumables","Equipment"],pack:"box"},
 club:{name:"Club & entertainment",jobs:"Events & bookings",one:"event",customers:"Guests",stock:"Bar stock",units:["bottle","can","litre","each"],categories:["Beer","Cider","Spirits","Wine","Soft drinks","Food"],pack:"crate"},
 poultry:{name:"Poultry farm",jobs:"Orders & deliveries",one:"order",customers:"Buyers",stock:"Feed & livestock",units:["kg","bird","egg","litre"],categories:["Starter feed","Grower feed","Finisher feed","Layers","Broilers","Eggs"],pack:"bag"},
 retail:{name:"Retail shop",jobs:"Orders",one:"order",customers:"Shoppers",stock:"Shop stock",units:["each","bottle","kg","litre"],categories:["Groceries","Clothing","Household","Electronics"],pack:"case"},
 construction:{name:"Construction",jobs:"Projects",one:"project",customers:"Clients",stock:"Site materials",units:["each","kg","metre","litre"],categories:["Cement","Timber","Steel","Tools"],pack:"pallet"},
 cleaning:{name:"Cleaning",jobs:"Cleaning visits",one:"visit",customers:"Clients",stock:"Cleaning supplies",units:["ml","litre","each","gram"],categories:["Detergents","Disinfectants","PPE","Equipment"],pack:"bottle"},
 landscaping:{name:"Landscaping",jobs:"Site visits",one:"visit",customers:"Clients",stock:"Garden supplies",units:["each","kg","metre","litre"],categories:["Plants","Soil","Irrigation","Tools"],pack:"tray"},
 agriculture:{name:"Agriculture",jobs:"Harvests & deliveries",one:"delivery",customers:"Buyers",stock:"Farm stock",units:["kg","litre","each","gram"],categories:["Seeds","Produce","Feed","Fertiliser"],pack:"bag"}
};
export function labels(id?:string){
 return id && Object.prototype.hasOwnProperty.call(presets,id) ? presets[id as keyof typeof presets] : presets.service;
}
