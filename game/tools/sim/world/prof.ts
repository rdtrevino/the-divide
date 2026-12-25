import { STUDY, playGame } from './sim';
const t=Date.now(); for (let i=0;i<6;i++) playGame(900+i,4,[STUDY,STUDY,STUDY,STUDY]); console.log((Date.now()-t)/6,'ms/game');
