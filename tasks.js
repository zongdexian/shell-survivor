'use strict';

// Daily tasks: progress is stored with the save and starts over at local midnight.
const DAILY_TASKS=[
  {id:'login', name:'登录游戏',        icon:'compass', goal:1,   reward:{gold:100}},
  {id:'runs',  name:'完成 1 局战斗',   icon:'battle',  goal:1,   reward:{gold:200}},
  {id:'kills', name:'击败 200 个敌人', icon:'skull',   goal:200, reward:{fragments:40}},
  {id:'chests',name:'打开 2 个宝箱',   icon:'chest',   goal:2,   reward:{fragments:50}},
  {id:'bosses',name:'击败 2 个 Boss',  icon:'crown',   goal:2,   reward:{blueprints:1}},
];
function dailyKey(now=new Date()){return `${now.getFullYear()}-${now.getMonth()+1}-${now.getDate()}`;}
function dailyState(){
  if(save.daily?.date!==dailyKey())save.daily={date:dailyKey(),progress:{login:1},claimed:{}};
  return save.daily;
}
function addDaily(id,amount=1){const d=dailyState();d.progress[id]=(d.progress[id]||0)+amount;}
function dailyReady(task){const d=dailyState();return !d.claimed[task.id]&&(d.progress[task.id]||0)>=task.goal;}
function rewardHTML({gold,fragments,blueprints}){
  return gold?PixelIcons.html('coin',18)+gold:fragments?PixelIcons.html('shard',18)+fragments:PixelIcons.html('tasks',18)+'六类图纸 ×'+blueprints;
}
function claimDaily(id){
  const task=DAILY_TASKS.find(t=>t.id===id);if(!task||!dailyReady(task))return;
  dailyState().claimed[id]=true;
  save.gold+=task.reward.gold||0;save.fragments+=task.reward.fragments||0;
  if(task.reward.blueprints)for(const slot in save.upgradeMaterials)save.upgradeMaterials[slot]+=task.reward.blueprints;
  writeSave();renderLobby();renderTasks();showToast('已领取：'+task.name);
}
function renderTasks(){
  const d=dailyState();
  document.getElementById('taskList').innerHTML=DAILY_TASKS.map(t=>{
    const value=Math.min(t.goal,d.progress[t.id]||0),done=!!d.claimed[t.id],ready=dailyReady(t);
    return `<div class="task-row${done?' done':''}">${PixelIcons.html(t.icon,34)}<div class="task-body"><strong>${t.name}</strong><div class="task-track"><i style="width:${value/t.goal*100}%"></i><span>${value} / ${t.goal}</span></div><div class="task-reward">${rewardHTML(t.reward)}</div></div><button class="px-btn ${ready?'gold':'grey'}" ${ready?'':'disabled'} onclick="claimDaily('${t.id}')">${done?'已领取':ready?'领取':'未完成'}</button></div>`;
  }).join('');
}
function openTasks(){renderTasks();document.getElementById('taskModal').hidden=false;}
function closeTasks(){document.getElementById('taskModal').hidden=true;}
function updateLobbyBadges(){
  document.getElementById('taskBadge').hidden=!DAILY_TASKS.some(dailyReady);
  document.getElementById('patrolBadge').hidden=!!save._patrolClaimed;
}
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.getElementById('taskModal').hidden)closeTasks();});
