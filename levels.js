(function(root){
const T=(t,d,dep,extra)=>Object.assign({t,d,dep},extra||{});
const LEVELS=[
{name:'Branch Line',blurb:'One track, three stations, a passing loop in the middle. Learn to make trains meet.',
 hint:'Click a waiting train, then choose Main or Loop. Trains that meet head-on need one of them to wait in the loop at Millbrook.',
 stations:[{n:'Alder Halt',loop:1},{n:'Millbrook',at:.5,loop:1},{n:'Corley',loop:1}],
 trains:[T('S',1,5),T('S',-1,15),T('F',1,45),T('S',-1,100),T('S',1,120),T('E',-1,160)]},
{name:'Market Day',blurb:'Four stations, two loops, and a slow freight that everybody gets stuck behind.',
 hint:'Sections are single track: a freight in the way means someone must wait in a loop. Fast trains can overtake in a loop too.',
 stations:[{n:'Ashby',loop:1},{n:'Bexley',at:.36,loop:1},{n:'Cray Green',at:.66,loop:1},{n:'Dunmore',loop:1}],
 trains:[T('F',1,0),T('S',-1,10),T('S',1,40),T('F',-1,60),T('E',1,95),T('S',-1,120),T('E',-1,150),T('S',1,175),T('F',1,190),T('S',-1,230)]},
{name:'Express Priority',blurb:'Expresses are due fast. Freights are slow and long. Only two of the middle stations have a loop.',
 hint:'Put freights into a loop early, let the express run through on Main, then release them. Watch the graph for crossing lines.',
 stations:[{n:'Eastgate',loop:1},{n:'Fenwick',at:.3},{n:'Garrow',at:.52,loop:1},{n:'Holm',at:.74,loop:1},{n:'Ingleby',loop:1}],
 trains:[T('F',1,0),T('F',-1,20),T('E',1,50),T('E',-1,75),T('S',1,90),T('S',-1,115),T('E',1,150),T('F',1,160),T('E',-1,185),T('S',-1,210),T('E',1,240),T('E',-1,260)]},
{name:'Signal Failure',blurb:'Five stations. A train will break down on the single line and block everything behind it.',
 hint:'When a train fails, the section is blocked in both directions. Reroute around it: hold others in loops until it clears.',
 stations:[{n:'Kelby',loop:1},{n:'Linton',at:.27,loop:1},{n:'Marsh End',at:.5,loop:1},{n:'Netherby',at:.73,loop:1},{n:'Oakham',loop:1}],
 events:[{at:120,ti:3,dur:45}],
 trains:[T('S',1,0),T('S',-1,10),T('F',1,25),T('E',-1,55),T('F',-1,80),T('E',1,100),T('S',1,130),T('S',-1,150),T('E',1,185),T('F',1,200),T('S',-1,220),T('E',-1,250),T('S',1,270)]},
{name:'Rush Hour',blurb:'The full timetable. Eighteen trains, five stations, two breakdowns. Good luck.',
 hint:'Think two moves ahead. Never let both tracks of a station fill with trains that want the same section.',
 stations:[{n:'Penrose',loop:1},{n:'Quarry Hill',at:.26,loop:1},{n:'Rydal',at:.5,loop:1},{n:'Stanmore',at:.74,loop:1},{n:'Thorne',loop:1}],
 events:[{at:140,ti:5,dur:40},{at:300,ti:12,dur:35}],
 trains:[T('S',1,0),T('S',-1,5),T('E',1,30),T('F',-1,40),T('S',1,60),T('E',-1,75),T('F',1,90),T('S',-1,105),T('E',1,125),T('S',1,140),T('E',-1,155),T('F',-1,175),T('S',1,190),T('E',1,215),T('S',-1,230),T('F',1,250),T('E',-1,270),T('S',-1,290)]}
];
if(typeof module!=='undefined')module.exports=LEVELS;else root.LEVELS=LEVELS;
})(typeof window!=='undefined'?window:globalThis);
