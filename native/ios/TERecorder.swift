// Appended to the generated AppDelegate.swift by scripts/mobile.mjs.
import AVFoundation

final class TERecorderState: NSObject {
    static let shared = TERecorderState()
    private let io = DispatchQueue(label: "transcribe.everything.audio")
    private var engine: AVAudioEngine?
    private var tap = false
    private var activeId: String?
    private var phase: Double = 0
    private var sum: Float = 0
    private var count = 0
    private var samples = [Int16]()
    private var seq = 0
    private var state = "stopped"
    private var errorText = ""
    private var accept = false

    static func directory(_ id: String) throws -> URL {
        guard UUID(uuidString: id) != nil else { throw NSError(domain: "TERecorder", code: 1, userInfo:[NSLocalizedDescriptionKey:"Invalid recording id"]) }
        let root = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        return root.appendingPathComponent("TERecordings", isDirectory: true).appendingPathComponent(id, isDirectory: true)
    }
    static func file(_ id: String, _ seq: Int) throws -> URL {
        guard seq >= 0 else { throw NSError(domain:"TERecorder",code:2,userInfo:[NSLocalizedDescriptionKey:"Invalid sequence"]) }
        return try directory(id).appendingPathComponent(String(format:"%09d.pcm",seq))
    }
    private func flush() throws {
        guard let id = activeId, !samples.isEmpty else { return }
        let data = samples.withUnsafeBytes { Data($0) }
        try data.write(to: Self.file(id,seq), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        seq += 1; samples.removeAll(keepingCapacity: true)
    }
    private func consume(_ block: [Float], rate: Double) {
        guard accept, rate > 0 else { return }
        do {
            for value in block {
                sum += value; count += 1; phase += 16000
                if phase >= rate {
                    let v = max(-1, min(1, sum / Float(max(count,1))))
                    samples.append(Int16((v * (v < 0 ? 32768 : 32767)).rounded()))
                    phase -= rate; sum = 0; count = 0
                    if samples.count == 16000 { try flush() }
                }
            }
        } catch {
            errorText = error.localizedDescription; state = "error"; accept = false
            DispatchQueue.main.async { self.engine?.pause() }
        }
    }
    func start(_ id: String) throws {
        let s = io.sync { state }
        guard s == "stopped" || s == "error" else { throw NSError(domain:"TERecorder",code:3,userInfo:[NSLocalizedDescriptionKey:"Recording is already active"]) }
        if engine != nil { stopAny() }
        let dir = try Self.directory(id)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        guard (try FileManager.default.contentsOfDirectory(atPath:dir.path)).isEmpty else { throw NSError(domain:"TERecorder",code:4,userInfo:[NSLocalizedDescriptionKey:"Recording already exists"]) }
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .default, options: [.allowBluetooth, .defaultToSpeaker])
        try session.setActive(true)
        let capture = AVAudioEngine()
        let input = capture.inputNode
        let format = input.outputFormat(forBus:0)
        guard format.sampleRate > 0, format.channelCount > 0 else { throw NSError(domain:"TERecorder",code:5,userInfo:[NSLocalizedDescriptionKey:"No microphone input"]) }
        io.sync { activeId=id; seq=0; samples=[]; phase=0; sum=0; count=0; state="starting";errorText="";accept=true }
        engine = capture
        input.installTap(onBus:0,bufferSize:1024,format:format) { [weak self] buffer,_ in
            guard let self=self,let channels=buffer.floatChannelData else { return }
            let n=Int(buffer.frameLength), c=Int(buffer.format.channelCount),rate=buffer.format.sampleRate
            var block=[Float](repeating:0,count:n)
            for j in 0..<c { for i in 0..<n { block[i]+=channels[j][i]/Float(c) } }
            self.io.async { self.consume(block,rate:rate) }
        }
        tap=true
        do { capture.prepare();try capture.start();io.sync{state="recording"} }
        catch { stopAny();throw error }
        NotificationCenter.default.removeObserver(self)
        NotificationCenter.default.addObserver(self, selector:#selector(interrupt(_:)), name:AVAudioSession.interruptionNotification, object:nil)
    }
    @objc private func interrupt(_ note: Notification) {
        guard let raw=note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,raw==AVAudioSession.InterruptionType.began.rawValue else { return }
        DispatchQueue.main.async { if let id=self.io.sync(execute:{self.activeId}) { self.pause(id) } }
    }
    func pause(_ id:String) {
        guard io.sync(execute:{activeId==id && state=="recording"}) else { return }
        engine?.pause()
        io.sync { accept=false; do {try flush();state="paused"} catch{state="error";errorText=error.localizedDescription} }
    }
    func resume(_ id:String) throws {
        guard io.sync(execute:{activeId==id && state=="paused"}) else { return }
        try AVAudioSession.sharedInstance().setActive(true)
        try engine?.start()
        io.sync { phase=0;sum=0;count=0;accept=true;state="recording" }
    }
    private func stopAny() {
        engine?.stop()
        if tap { engine?.inputNode.removeTap(onBus:0);tap=false }
        engine=nil
        io.sync { accept=false;do{try flush();if state != "error"{state="stopped"}}catch{state="error";errorText=error.localizedDescription} }
        try? AVAudioSession.sharedInstance().setActive(false,options:.notifyOthersOnDeactivation)
        NotificationCenter.default.removeObserver(self)
    }
    func stop(_ id:String){if io.sync(execute:{activeId==id}){stopAny()}}
    func snapshot(_ id:String)->(String,String){return io.sync{activeId==id ? (state,errorText):("stopped","")}}
}

@objc(TERecorderPlugin)
public class TERecorderPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TERecorderPlugin"
    public let jsName = "TERecorder"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name:"start",returnType:CAPPluginReturnPromise),
        CAPPluginMethod(name:"status",returnType:CAPPluginReturnPromise),
        CAPPluginMethod(name:"pause",returnType:CAPPluginReturnPromise),
        CAPPluginMethod(name:"resume",returnType:CAPPluginReturnPromise),
        CAPPluginMethod(name:"stop",returnType:CAPPluginReturnPromise),
        CAPPluginMethod(name:"read",returnType:CAPPluginReturnPromise),
        CAPPluginMethod(name:"ack",returnType:CAPPluginReturnPromise)
    ]
    @objc func start(_ call: CAPPluginCall) {
        guard let id=call.getString("id") else {call.reject("Missing recording id");return}
        AVAudioSession.sharedInstance().requestRecordPermission { allowed in
            DispatchQueue.main.async {
                guard allowed else {call.reject("Microphone permission denied");return}
                do {try TERecorderState.shared.start(id);call.resolve()}catch{call.reject(error.localizedDescription)}
            }
        }
    }
    @objc func status(_ call:CAPPluginCall){let r=TERecorderState.shared.snapshot(call.getString("id") ?? "");call.resolve(["state":r.0,"error":r.1])}
    @objc func pause(_ call:CAPPluginCall){DispatchQueue.main.async{TERecorderState.shared.pause(call.getString("id") ?? "");call.resolve()}}
    @objc func resume(_ call:CAPPluginCall){DispatchQueue.main.async{do{try TERecorderState.shared.resume(call.getString("id") ?? "");call.resolve()}catch{call.reject(error.localizedDescription)}}}
    @objc func stop(_ call:CAPPluginCall){DispatchQueue.main.async{TERecorderState.shared.stop(call.getString("id") ?? "");call.resolve()}}
    @objc func read(_ call:CAPPluginCall){
        do {
            let path=try TERecorderState.file(call.getString("id") ?? "",call.getInt("seq") ?? -1)
            if !FileManager.default.fileExists(atPath:path.path){call.resolve(["found":false]);return}
            let data=try Data(contentsOf:path)
            call.resolve(["found":true,"data":data.base64EncodedString()])
        }catch{call.reject(error.localizedDescription)}
    }
    @objc func ack(_ call:CAPPluginCall){
        do{let path=try TERecorderState.file(call.getString("id") ?? "",call.getInt("seq") ?? -1);if FileManager.default.fileExists(atPath:path.path){try FileManager.default.removeItem(at:path)};call.resolve()}catch{call.reject(error.localizedDescription)}
    }
}

@objc(TEBridgeViewController)
class TEBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() { bridge?.registerPluginInstance(TERecorderPlugin()) }
}
