'use strict';
const {app, BrowserWindow, Menu, dialog, clipboard} = require('electron');
const path = require('node:path');
let main, room;

async function start() {
  room = await require('../server.cjs');
  main = new BrowserWindow({
    title:'Oddword', width:1230, height:910, minWidth:540, minHeight:520,
    icon:path.join(__dirname,'icon.png'), backgroundColor:'#6035d5',
    show:false, autoHideMenuBar:true,
    webPreferences:{sandbox:true, contextIsolation:true, nodeIntegration:false}
  });
  const contents=main.webContents;
  contents.setWindowOpenHandler(()=>({action:'deny'}));
  contents.on('will-navigate',(e,url)=>{if(url!==room.hostUrl)e.preventDefault()});
  contents.session.setPermissionRequestHandler((_wc,_permission,answer)=>answer(false));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:'Kambarys',submenu:[
      {label:'Kopijuoti prisijungimo nuorodą',accelerator:'Ctrl+K',click:()=>clipboard.writeText(room.joinUrl)},
      {role:'reload',label:'Atnaujinti rodinį'},
      {role:'togglefullscreen',label:'Visas ekranas'},
      {role:'close',label:'Uždaryti'}
    ]},
    {label:'Taisymas',submenu:[{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}]}
  ]));
  main.on('close',e=>{
    if(dialog.showMessageBoxSync(main,{
      type:'question',title:'Oddword',message:'Uždaryti kambarį?',
      detail:'Žaidimas baigsis ir visi žaidėjai bus atjungti.',
      buttons:['Tęsti žaidimą','Uždaryti'],defaultId:0,cancelId:0
    })!==1)e.preventDefault();
  });
  await main.loadURL(room.hostUrl);
  main.show();
}

if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>{
    if(!main)return;
    if(main.isMinimized())main.restore();
    main.focus();
  });
  app.on('window-all-closed',()=>app.quit());
  app.on('will-quit',()=>room?.server.close());
  app.whenReady().then(start).catch(error=>{
    dialog.showErrorBox('Oddword',error.code==='EADDRINUSE'?
      '3220 prievadas užimtas. Uždaryk kitą žaidimo langą ir bandyk dar kartą.':error.message);
    app.exit(1);
  });
}
