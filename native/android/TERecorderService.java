package com.transcribeeverything.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.UUID;

/** Foreground microphone service. Each committed file is one independently recoverable PCM chunk. */
public final class TERecorderService extends Service {
    static final String CHANNEL = "te_recording";
    static final int NOTIFICATION = 1213;
    static volatile Session current;
    static class Session {
        final String id; final File directory; final boolean enhance;
        volatile String state = "starting", error = "";
        volatile boolean pause = false, stop = false;
        int seq = 0;
        Session(String id, File directory, boolean enhance) { this.id=id;this.directory=directory;this.enhance=enhance; }
    }
    static boolean validId(String id) {
        try { return id != null && UUID.fromString(id).toString().equalsIgnoreCase(id); }
        catch (IllegalArgumentException e) { return false; }
    }
    static File directory(android.content.Context c, String id) {
        if (!validId(id)) throw new IllegalArgumentException("Invalid recording id");
        return new File(new File(c.getFilesDir(), "te-recordings"), id);
    }
    static File chunkFile(File dir, int seq) {
        if(seq<0)throw new IllegalArgumentException("Invalid sequence");
        return new File(dir, String.format(java.util.Locale.ROOT, "%09d.pcm", seq));
    }
    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if(intent==null)return START_NOT_STICKY;
        if("stop".equals(intent.getAction())) { if(current!=null)current.stop=true;return START_NOT_STICKY; }
        String id=intent.getStringExtra("id");
        if(!validId(id)){stopSelf();return START_NOT_STICKY;}
        if(current!=null && !current.state.equals("stopped") && !current.state.equals("error"))return START_NOT_STICKY;
        Session s=new Session(id,directory(this,id),intent.getBooleanExtra("enhance",true));
        current=s;
        try {
            if(!s.directory.exists()&&!s.directory.mkdirs())throw new IOException("Cannot create recording directory");
            if(Build.VERSION.SDK_INT>=26){
                NotificationChannel ch=new NotificationChannel(CHANNEL,"Active voice recording",NotificationManager.IMPORTANCE_LOW);
                getSystemService(NotificationManager.class).createNotificationChannel(ch);
            }
            Intent stopIntent=new Intent(this,TERecorderService.class).setAction("stop");
            PendingIntent stop=PendingIntent.getService(this,100,stopIntent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            Intent open=getPackageManager().getLaunchIntentForPackage(getPackageName());
            PendingIntent content=PendingIntent.getActivity(this,101,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder n=Build.VERSION.SDK_INT>=26?new Notification.Builder(this,CHANNEL):new Notification.Builder(this);
            n.setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentTitle("Transcribe Everything is recording")
              .setContentText("Audio is saved locally. Tap Stop to end capture.").setContentIntent(content)
              .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause,"Stop",stop).build())
              .setOngoing(true).setOnlyAlertOnce(true);
            if(Build.VERSION.SDK_INT>=29)startForeground(NOTIFICATION,n.build(),android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
            else startForeground(NOTIFICATION,n.build());
            new Thread(()->capture(s),"TE-microphone").start();
        }catch(Exception e){s.error=e.toString();s.state="error";stopSelf();}
        return START_NOT_STICKY;
    }
    private void flush(Session s, short[] audio, int count) throws IOException {
        if(count<=0)return;
        File target=chunkFile(s.directory,s.seq);
        File temp=new File(s.directory,target.getName()+".tmp");
        ByteBuffer bytes=ByteBuffer.allocate(count*2).order(ByteOrder.LITTLE_ENDIAN);
        for(int i=0;i<count;i++)bytes.putShort(audio[i]);
        try(FileOutputStream out=new FileOutputStream(temp)){out.write(bytes.array());out.flush();out.getFD().sync();}
        if(!temp.renameTo(target))throw new IOException("Cannot commit audio chunk");
        s.seq++;
    }
    private void capture(Session s) {
        AudioRecord audio=null; PowerManager.WakeLock wake=null;
        short[] buffer=new short[16000];int used=0;boolean started=false;
        try{
            PowerManager pm=(PowerManager)getSystemService(POWER_SERVICE);
            wake=pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"TranscribeEverything:recording");
            wake.acquire();
            int size=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
            if(size<=0)throw new IOException("Microphone does not support 16 kHz PCM");
            audio=new AudioRecord(s.enhance?MediaRecorder.AudioSource.VOICE_RECOGNITION:MediaRecorder.AudioSource.MIC,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(size,32000));
            if(audio.getState()!=AudioRecord.STATE_INITIALIZED)throw new IOException("Microphone initialization failed");
            audio.startRecording();started=true;
            if(audio.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IOException("Microphone did not start");
            s.state="recording";
            while(!s.stop){
                if(s.pause){
                    if(started){audio.stop();started=false;flush(s,buffer,used);used=0;}
                    s.state="paused";Thread.sleep(75);continue;
                }
                if(!started){audio.startRecording();started=true;s.state="recording";}
                int n=audio.read(buffer,used,Math.min(1600,buffer.length-used),AudioRecord.READ_BLOCKING);
                if(n<0)throw new IOException("Audio capture interrupted: "+n);
                if(n==0){Thread.sleep(20);continue;}
                used+=n;
                if(used==buffer.length){flush(s,buffer,used);used=0;}
            }
            if(started){audio.stop();started=false;}
            flush(s,buffer,used);used=0;s.state="stopped";
        }catch(Exception e){s.error=e.toString();try{flush(s,buffer,used);}catch(Exception ignored){}s.state="error";}
        finally{
            if(audio!=null){if(started)try{audio.stop();}catch(Exception ignored){}audio.release();}
            if(wake!=null&&wake.isHeld())wake.release();
            stopForeground(true);stopSelf();
        }
    }
    @Override public void onDestroy(){if(current!=null)current.stop=true;super.onDestroy();}
}
