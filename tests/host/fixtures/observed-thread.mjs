// Anonymous long-chat layout. No content from an actual conversation.
export const originalThread=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
 body{margin:0}header{position:fixed;inset:0 0 auto 227px;height:52px;pointer-events:none;z-index:30}
 [data-app-shell-main-titlebar]{height:100%;display:flex;align-items:center;justify-content:space-between}
 header button{pointer-events:auto;height:36px;width:200px}
 [data-app-shell-main-pane]{position:fixed;inset:0 0 0 227px}
 #stage{position:relative}
 #port{box-sizing:border-box;overflow:auto;height:100vh;padding-top:84px}
 #reading{display:flex;flex-direction:column;overflow:clip}
 [data-thread-user-message-navigation-content]{width:808px;margin:auto}
 p{width:768px;height:52px;margin:0 auto}
 #bar{position:absolute;bottom:0;width:100%}
 [data-thread-scroll-footer]{position:relative;padding-bottom:24px}
 form{display:flex;width:768px;margin:auto;height:52px}
 textarea{flex:1}
 </style><body><main data-app-shell-main-surface tabindex="-1">
 <header data-app-shell-titlebar><div data-app-shell-main-titlebar><button>项目</button><button>分享</button></div></header>
 <div data-app-shell-main-pane><div id=stage><div id=port role=region tabindex=0 data-app-action-timeline-scroll>
 <div id=reading><div data-thread-user-message-navigation-content>${'<p>合成长文</p>'.repeat(360)}</div></div>
 <div id=bar><div data-thread-scroll-footer><button id=latest style="opacity:0;pointer-events:none;position:absolute;left:50%;top:-56px;width:32px;height:32px">到底部</button><form data-chatgpt-composer data-composer-placement=thread>
 <textarea>未发送的文字</textarea><button type=button>添加</button></form></div></div>
 </div></div></div></main></body></html>`;
export const findThread=originalThread
  .replace('data-app-action-timeline-scroll>', 'data-app-action-timeline-scroll data-thread-reading>')
  .replace('<form data-chatgpt-composer','<div data-thread-composer-backdrop><form data-thread-find-composer')
  .replace('</form>','</form></div>');
