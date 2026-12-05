package com.transcribeeverything.app;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.util.Base64;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileInputStream;
import java.io.ByteArrayOutputStream;

@CapacitorPlugin(name="TERecorder",permissions={@Permission(alias="microphone",strings={Manifest.permission.RECORD_AUDIO})})
public final class TERecorderPlugin extends Plugin {
    @PluginMethod public void start(PluginCall call){
        if(getPermissionState("microphone")!=PermissionState.GRANTED){requestPermissionForAlias("microphone",call,"micResult");return;}
        begin(call);
    }
    @PermissionCallback private void micResult(PluginCall call){
        if(getPermissionState("microphone")!=PermissionState.GRANTED){call.reject("Microphone permission denied");return;}
        begin(call);
    }
    private void begin(PluginCall call){
        try{
            String id=call.getString("id");if(!TERecorderService.validId(id))throw new IllegalArgumentException("Invalid recording id");
            TERecorderService.Session s=TERecorderService.current;
            if(s!=null&&!s.state.equals("stopped")&&!s.state.equals("error"))throw new IllegalStateException("A recording is already active");
            File directory=TERecorderService.directory(getContext(),id);
            if(directory.exists()&&directory.list()!=null&&directory.list().length>0)throw new IllegalStateException("Recording already exists");
            Intent intent=new Intent(getContext(),TERecorderService.class).putExtra("id",id).putExtra("enhance",call.getBoolean("enhance",true));
            ContextCompat.startForegroundService(getContext(),intent);call.resolve();
        }catch(Exception e){call.reject(e.getMessage(),e);}
    }
    private TERecorderService.Session session(PluginCall call){
        TERecorderService.Session s=TERecorderService.current;
        return s!=null&&s.id.equals(call.getString("id"))?s:null;
    }
    @PluginMethod public void status(PluginCall call){
        TERecorderService.Session s=session(call);JSObject out=new JSObject();
        out.put("state",s==null?"stopped":s.state);out.put("error",s==null?"":s.error);call.resolve(out);
    }
    @PluginMethod public void pause(PluginCall call){TERecorderService.Session s=session(call);if(s!=null)s.pause=true;call.resolve();}
    @PluginMethod public void resume(PluginCall call){TERecorderService.Session s=session(call);if(s!=null)s.pause=false;call.resolve();}
    @PluginMethod public void stop(PluginCall call){TERecorderService.Session s=session(call);if(s!=null)s.stop=true;call.resolve();}
    private File file(PluginCall call){
        Integer seq=call.getInt("seq");if(seq==null||seq<0)throw new IllegalArgumentException("Invalid sequence");
        return TERecorderService.chunkFile(TERecorderService.directory(getContext(),call.getString("id")),seq);
    }
    @PluginMethod public void read(PluginCall call){
        try{
            File f=file(call);JSObject out=new JSObject();if(!f.isFile()){out.put("found",false);call.resolve(out);return;}
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();try(FileInputStream in=new FileInputStream(f)){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)bytes.write(b,0,n);}
            out.put("found",true);out.put("data",Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP));call.resolve(out);
        }catch(Exception e){call.reject(e.getMessage(),e);}
    }
    @PluginMethod public void ack(PluginCall call){try{File f=file(call);if(f.exists()&&!f.delete())throw new IllegalStateException("Cannot clear committed native chunk");call.resolve();}catch(Exception e){call.reject(e.getMessage(),e);}}
}
