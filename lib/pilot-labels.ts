export const presets={
 service:{name:"Service business",jobs:"Jobs",one:"job",customers:"Customers",stock:"Inventory",units:["each","kg","litres","boxes","metres","hours"]},
 club:{name:"Club & entertainment",jobs:"Events & bookings",one:"event",customers:"Guests",stock:"Bar stock",units:["crates","bottles","cans","litres","each"]},
 poultry:{name:"Poultry farm",jobs:"Orders & deliveries",one:"order",customers:"Buyers",stock:"Feed & livestock",units:["bags","kg","birds","trays","each","litres"]}
};
export function labels(id?:string){return id==="club"?presets.club:id==="poultry"?presets.poultry:presets.service;}
