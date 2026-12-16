// A result belongs to the exact dossier, role and project at launch.
export function roleZoneGuard(dossier,work,getDossier,getWork){
 const role=dossier.active;
 return ()=>getDossier()===dossier && dossier.active===role && dossier.current===work && getWork()===work;
}
