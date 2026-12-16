// A result belongs to the exact dossier, role and project at launch.
export function roleZoneGuard(dossier,work,getDossier,getWork){
 const role=dossier.active, epoch=dossier.epoch;
 const mesh=work.revision;
 return ()=>getDossier()===dossier && dossier.epoch===epoch && dossier.active===role && dossier.current===work && getWork()===work && work.revision===mesh;
}
