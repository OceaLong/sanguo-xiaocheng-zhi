package cn.chuanling.journeytest;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.graphics.Bitmap;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Signs separately from the release APK. Accelerates only the clock in a fresh disposable profile. */
public final class Journey extends Instrumentation {
    private static final String PACKAGE = "cn.chuanling.bingzhi";
    private volatile WebView web;
    private Class<?> runtime;
    private Method read, write, publish, frame, send;
    private Object original;
    private long now;
    private volatile String pending = "", captured = "", result = "", failure = "";

    @Override public void onCreate(Bundle arguments) { super.onCreate(arguments); start(); }

    private static Object field(Class<?> cls, Object owner, String name) throws Exception {
        Field member = cls.getDeclaredField(name);
        member.setAccessible(true);
        return member.get(owner);
    }

    public final class TestClock {
        @JavascriptInterface public synchronized long clock() {return now;}
        @JavascriptInterface public synchronized void advance(long at) {
            if (at < now) throw new IllegalArgumentException("Clock rewind");
            now = at;
        }
        @JavascriptInterface public String readSave() throws Exception {return (String)read.invoke(original);}
        @JavascriptInterface public boolean writeSave(String json) throws Exception {return (boolean)write.invoke(original,json);}
        @JavascriptInterface public void publishFrame(String json) throws Exception {publish.invoke(original,json);}
        @JavascriptInterface public String latest() throws Exception {return (String)frame.invoke(null,"");}
        @JavascriptInterface public void input(String json) throws Exception {send.invoke(null,json);}
        @JavascriptInterface public void capture(String key) {
            if (!key.matches("[a-z0-9-]{1,32}")) throw new IllegalArgumentException("Invalid capture key");
            pending=key;
        }
        @JavascriptInterface public boolean recorded(String key) {return captured.equals(key);}
        @JavascriptInterface public void done(String json) {result=json;}
        @JavascriptInterface public void failed(String details) {failure=details;}
    }

    @Override public void callActivityOnCreate(Activity activity, Bundle state) {
        super.callActivityOnCreate(activity,state);
        if (!activity.getClass().getName().equals("com.godot.game.GodotApp")) return;
        activity.getWindow().getDecorView().post(()->{
            try {
                runtime=Class.forName(PACKAGE+".CampaignRuntime");
                Object current=field(runtime,null,"current");
                WebView page=(WebView)field(runtime,current,"page");
                original=field(runtime,current,"bridge");
                Class<?> bridge=original.getClass();
                read=bridge.getMethod("readSave");
                write=bridge.getMethod("writeSave",String.class);
                publish=bridge.getMethod("publishFrame",String.class);
                frame=runtime.getMethod("campaignFrame",String.class);
                send=runtime.getMethod("campaignAction",String.class);
                now=(long)bridge.getMethod("clock").invoke(original);
                String entry=(String)field(Class.forName(PACKAGE+".LocalPages"),null,"START");
                page.stopLoading();
                page.removeJavascriptInterface("NativeGame");
                page.addJavascriptInterface(new TestClock(),"NativeGame");
                page.loadUrl(entry);
                web=page;
            } catch (Exception ex) {failure=ex.toString();}
        });
    }

    private String script() throws IOException {
        try (InputStream source=getContext().getAssets().open("journey.js");
             ByteArrayOutputStream text=new ByteArrayOutputStream()) {
            byte[] buffer=new byte[8192];
            int count;
            while((count=source.read(buffer))!=-1)text.write(buffer,0,count);
            return new String(text.toByteArray(),StandardCharsets.UTF_8);
        }
    }

    private String eval(String code) throws InterruptedException {
        AtomicReference<String> value=new AtomicReference<>("");
        CountDownLatch done=new CountDownLatch(1);
        runOnMainSync(()->web.evaluateJavascript(code,answer->{value.set(answer);done.countDown();}));
        if (!done.await(20,TimeUnit.SECONDS)) throw new IllegalStateException("WebView timeout");
        return value.get();
    }

    private static boolean terrainVisible(Bitmap image) {
        // Sample the stage away from text, HUD and the system bars to reject the startup splash.
        boolean[] bins=new boolean[4096];
        int different=0;
        for (int y=image.getHeight()/4; y<image.getHeight()*3/4; y+=9)
            for (int x=image.getWidth()/9; x<image.getWidth()*2/5; x+=9) {
                int c=image.getPixel(x,y);
                int index=((c>>12)&0xf00)|((c>>8)&0xf0)|((c>>4)&0xf);
                if (!bins[index]) {bins[index]=true; different++;}
            }
        return different>36;
    }

    private static boolean hudVisible(Bitmap image) {
        int row=image.getHeight()/20, dark=0, pixels=0;
        for (int x=image.getWidth()/8; x<7*image.getWidth()/8; x+=5) {
            int rgb=image.getPixel(x,row);
            if (((rgb>>16)&255)<78 && ((rgb>>8)&255)<93 && (rgb&255)<100) dark++;
            pixels++;
        }
        return dark>pixels*2/3;
    }

    private void screenshot(String key) throws IOException {
        // Give the production camera and deferred meshes time to present on the emulator GPU.
        SystemClock.sleep(key.equals("map")?3500:2350);
        Bitmap image=getUiAutomation().takeScreenshot();
        if (image==null) throw new IOException("Missing Android Surface screenshot");
        if (key.equals("map")) {
            long until=SystemClock.elapsedRealtime()+60000;
            while (!terrainVisible(image)) {
                image.recycle();
                if (SystemClock.elapsedRealtime()>until) throw new IOException("Godot terrain did not render");
                SystemClock.sleep(400);
                image=getUiAutomation().takeScreenshot();
                if (image==null)throw new IOException("Lost game Surface");
            }
            while (!hudVisible(image)) {
                image.recycle();
                if (SystemClock.elapsedRealtime()>until) throw new IOException("Native map controls did not appear");
                SystemClock.sleep(350);
                image=getUiAutomation().takeScreenshot();
                if(image==null)throw new IOException("Lost game Surface");
            }
        }
        try (FileOutputStream file=new FileOutputStream(new File(getTargetContext().getFilesDir(),"journey-"+key+".png"))) {
            if(!image.compress(Bitmap.CompressFormat.PNG,100,file))throw new IOException("PNG encoding failed");
        } finally {image.recycle();}
    }

    @Override public void onStart() {
        Bundle output=new Bundle();
        try {
            if(!getTargetContext().getSharedPreferences("campaign",0).getString("save","").isEmpty())
                throw new IllegalStateException("Use an empty disposable Android user. Existing progress preserved.");
            Intent launch=getTargetContext().getPackageManager().getLaunchIntentForPackage(PACKAGE);
            startActivitySync(launch);
            long until=SystemClock.elapsedRealtime()+65000;
            while(web==null || !"true".equals(eval("typeof NativeGame==='object' && typeof NativeGame.latest==='function' && !!window.CampaignNative && !!NativeGame.latest()"))) {
                if(!failure.isEmpty())throw new IllegalStateException(failure);
                if(SystemClock.elapsedRealtime()>until)throw new IOException("Local rules runtime did not start");
                SystemClock.sleep(180);
            }
            String api="const io={frame:()=>NativeGame.latest(),read:()=>NativeGame.readSave(),send:s=>NativeGame.input(s),"
                +"time:t=>{NativeGame.advance(t);window.dispatchEvent(new Event('gamepulse'))},"
                +"capture:async key=>{NativeGame.capture(key);while(!NativeGame.recorded(key))await new Promise(r=>setTimeout(r,40))}};";
            eval("(()=>{"+api+"("+script()+")(io).then(v=>NativeGame.done(JSON.stringify(v)))"
                    +".catch(e=>NativeGame.failed(String(e)+' '+e.stack));})()");
            until=SystemClock.elapsedRealtime()+600000;
            while(result.isEmpty() && failure.isEmpty()) {
                String key=pending;
                if(!key.equals(captured)) {
                    screenshot(key);
                    captured=key;
                    Bundle progress=new Bundle();
                    progress.putString("capture",key);
                    sendStatus(1,progress);
                }
                if(SystemClock.elapsedRealtime()>until)throw new IOException("Season timeout after "+captured);
                SystemClock.sleep(70);
            }
            if(!failure.isEmpty())throw new IllegalStateException(failure);
            output.putString("journey",result);
            finish(Activity.RESULT_OK,output);
        } catch(Throwable ex) {
            output.putString("failure",ex.toString());
            finish(Activity.RESULT_CANCELED,output);
        }
    }
}
