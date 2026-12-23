import Fluent
import Vapor

/// Bounds simultaneous body collection per account so one token holder cannot pin many large buffers.
actor UploadSlots {
    private var active: [UUID: Int] = [:]
    let limit: Int
    init(limit: Int = 4) { self.limit = limit }
    func acquire(_ owner: UUID) -> Bool {
        let n = active[owner, default: 0]
        guard n < limit else { return false }
        active[owner] = n + 1
        return true
    }
    func release(_ owner: UUID) {
        let n = active[owner, default: 0]
        if n <= 1 { active[owner] = nil } else { active[owner] = n - 1 }
    }
}

struct AttachmentController: RouteCollection {
    private let slots = UploadSlots()

    /// Body limit for the upload PUT; ATTACHMENT_MAX_BYTES.
    let maxBytes: Int
    init(maxBytes: Int = AttachmentLimits.defaultMaxBytes) { self.maxBytes = maxBytes }

    func boot(routes: any RoutesBuilder) throws {
        let v1 = routes.grouped("v1")
        v1.post("attachments", "begin", use: begin)
        v1.on(.PUT, "attachments", ":id", "upload", body: .stream, use: upload)
        v1.post("attachments", ":id", "complete", use: complete)
        v1.delete("attachments", ":id", use: abort)
        v1.get("attachments", ":id", "download", use: download)
        v1.get("attachments", ":id", "preview", use: preview)
        v1.get("attachments", ":id", "view", use: view)
        v1.get("tasks", ":id", "attachments", use: list)
        v1.post("attachments", ":id", "superseded", use: superseded)
    }
    private func id(_ req: Request) throws -> UUID {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        return id
    }
    private func service(_ req: Request) -> AttachmentService { AttachmentService(settings: req.application.settings) }
    @Sendable func begin(_ req: Request) async throws -> UploadCapability {
        let user = try await req.requireUser()
        return try await service(req).begin(req.content.decode(BeginAttachment.self), user: user, db: req.db)
    }
    @Sendable func upload(_ req: Request) async throws -> HTTPStatus {
        guard let token = req.headers.bearerAuthorization?.token else { throw Abort(.notFound) }
        let id = try id(req)
        let service = service(req)
        // Capability first: nothing of the body is buffered for callers without a valid, current upload token.
        let owner = try await service.checkUploadCapability(id, token: token, db: req.db)
        if let length = req.headers.first(name: .contentLength).flatMap(Int.init), length > maxBytes { throw Abort(.payloadTooLarge) }
        guard await slots.acquire(owner) else { throw Abort(.tooManyRequests, reason: "too_many_parallel_uploads") }
        do {
            let buffer = try await req.body.collect(max: maxBytes).get()
            try await service.upload(id, token: token, data: Data(buffer?.readableBytesView ?? ByteBuffer().readableBytesView), db: req.db)
        } catch {
            await slots.release(owner)
            throw error
        }
        await slots.release(owner)
        return .noContent
    }
    /// Optional body of `complete`: the chat (question or review) the upload belongs to.
    struct CompleteInput: Content { var questionID: UUID?; var reviewID: UUID? }
    @Sendable func complete(_ req: Request) async throws -> AttachmentDTO {
        let user = try await req.requireUser()
        let target = (try? req.content.decode(CompleteInput.self)) ?? CompleteInput()
        let thread = CommentService.Target(questionID: target.questionID, reviewID: target.reviewID)
        // A foreign or unknown thread is refused before the upload is completed.
        if let a = try await Attachment.find(id(req), on: req.db) {
            try await AttachmentService.authorize(a, user: user, db: req.db, role: .edit)
            // A task-less memo has no chat to be recorded in.
            if a.hasTask { try await CommentService.validate(thread, taskID: a.taskID, on: req.db) }
        }
        let dto = try await service(req).complete(id(req), user: user, db: req.db)
        // A person's upload becomes a chat entry so agents reading the chat learn about the file.
        if let a = try await Attachment.find(dto.id, on: req.db), a.hasTask {
            try await AttachmentChat.record(a, user: user, target: thread, on: req.db)
        }
        return dto
    }
    @Sendable func abort(_ req: Request) async throws -> HTTPStatus {
        let user = try await req.requireUser()
        try await service(req).abort(id(req), user: user, db: req.db)
        return .noContent
    }
    struct SupersededInput: Content { var superseded: Bool }
    @Sendable func superseded(_ req: Request) async throws -> AttachmentDTO {
        let user = try await req.requireUser()
        guard let input = try? req.content.decode(SupersededInput.self) else { throw Abort(.badRequest, reason: "invalid_superseded") }
        return try await AttachmentService.setSuperseded(id(req), superseded: input.superseded, user: user, db: req.db)
    }
    @Sendable func list(_ req: Request) async throws -> [AttachmentDTO] {
        let user = try await req.requireUser()
        guard let taskID = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        let access = ProjectAccess(user: user, db: req.db)
        let task = try await access.task(taskID)
        _ = try await access.project(task.projectID)
        return try await Attachment.query(on: req.db).filter(\.$taskID == taskID).filter(\.$status == "complete")
            .sort(\.$id).all().map(AttachmentDTO.init)
    }
    @Sendable func download(_ req: Request) async throws -> Response { try await file(req, preview: false) }
    @Sendable func preview(_ req: Request) async throws -> Response { try await file(req, preview: true) }
    /// The PDF for the PWA's new tab (card BE8064D1): inline, PDFs only. The preview route stays images-only, because the Apple apps
    /// tell a PDF variant (tile) from a picture by its 415.
    @Sendable func view(_ req: Request) async throws -> Response { try await file(req, preview: false, view: true) }
    private func file(_ req: Request, preview: Bool, view: Bool = false) async throws -> Response {
        guard !preview, !view, req.query[String.self, at: "sig"] != nil else { return try await fileCore(req, preview: preview, view: view) }
        // Signed link: Vapor's error logger prints the full URL, and the signature is a credential until it expires.
        // So failures become plain responses here and are never thrown (nothing to log).
        do { return try await fileCore(req, preview: false) }
        catch { return Response(status: (error as? any AbortError)?.status ?? .internalServerError) }
    }
    /// Session responses may be kept by the browser but are revalidated every time, so every use passes the
    /// permission check; voice recordings and signed links are not kept at all (card 0192C7E4).
    private static func matches(_ req: Request, _ tag: String) -> Bool {
        req.headers.first(name: .ifNoneMatch)?.split(separator: ",").contains {
            var value = $0.trimmingCharacters(in: .whitespaces)
            if value.hasPrefix("W/") { value.removeFirst(2) }
            return value == tag
        } ?? false
    }

    private func fileCore(_ req: Request, preview: Bool, view: Bool = false) async throws -> Response {
        // Signed agent link (get_attachment_download): no session, valid for this attachment until `exp`, GET only.
        var signed = false
        if !preview, req.query[String.self, at: "sig"] != nil {
            let key = try await AttachmentLink.resolveKey(db: req.db)
            guard req.method == .GET, AttachmentLink.verify(id: try id(req), exp: req.query[String.self, at: "exp"], sig: req.query[String.self, at: "sig"], key: key)
            else { throw Abort(.notFound) }
            signed = true
        }
        let user: User? = signed ? nil : try await req.requireUser()
        guard let a = try await Attachment.find(id(req), on: req.db), a.status == "complete" else { throw Abort(.notFound) }
        if let user { try await AttachmentService.authorize(a, user: user, db: req.db) }
        guard !preview || a.mediaType.hasPrefix("image/") else { throw Abort(.unsupportedMediaType) }
        guard !view || a.mediaType == "application/pdf" else { throw Abort(.unsupportedMediaType) }
        let service = service(req)
        let cacheable = !signed && !a.mediaType.hasPrefix("audio/")
        let small = preview && req.query[String.self, at: "size"] == "small"
        var headers = HTTPHeaders()
        headers.replaceOrAdd(name: .cacheControl, value: signed ? "no-store" : cacheable ? "private, no-cache" : "private, no-store")
        // The content of a completed attachment never changes, so its checksum is the validator.
        let originalTag = "\"\(a.checksum)\""
        let smallTag = "\"\(a.checksum)-s1\""
        if cacheable {
            let tag = small ? smallTag : originalTag
            headers.replaceOrAdd(name: .eTag, value: tag)
            if Self.matches(req, tag) { return Response(status: .notModified, headers: headers) }
        }
        var mediaType = a.mediaType
        let data: Data
        if small, let thumbnail = try await ThumbnailStore.thumbnail(for: a, service: service, db: req.db) {
            data = thumbnail
            mediaType = "image/jpeg"
        } else {
            // The original stands in for a missing small preview, under its own validator: a preview made later
            // must not be hidden behind it.
            if cacheable, small {
                headers.replaceOrAdd(name: .eTag, value: originalTag)
                if Self.matches(req, originalTag) {
                    if let user { try await AttachmentService.authorize(a, user: user, db: req.db) }
                    return Response(status: .notModified, headers: headers)
                }
            }
            data = try await service.store(for: a).get(key: a.objectKey, db: req.db)
            try service.validate(data, for: a)
        }
        // Recheck after storage I/O so revoked access cannot reuse an earlier authorization.
        if let user { try await AttachmentService.authorize(a, user: user, db: req.db) }
        headers.replaceOrAdd(name: .contentType, value: mediaType)
        if signed { headers.replaceOrAdd(name: "Referrer-Policy", value: "no-referrer") }
        headers.replaceOrAdd(name: "X-Content-Type-Options", value: "nosniff")
        // The sandbox CSP stops the browser's own PDF view; a PDF is no script carrier, nosniff and default-src 'none' stay.
        let inlinePDF = view
        headers.replaceOrAdd(name: "Content-Security-Policy", value: inlinePDF ? "default-src 'none'" : "default-src 'none'; sandbox")
        let filename = a.filename.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "attachment"
        headers.replaceOrAdd(name: .contentDisposition, value: "\(preview || view ? "inline" : "attachment"); filename*=UTF-8''\(filename)")
        headers.replaceOrAdd(name: .acceptRanges, value: "bytes")
        // Bytes are always verified as a whole (size, magic bytes, SHA-256) before any range is cut out.
        switch ByteRange.parse(req.headers.first(name: .range), size: data.count) {
        case .full:
            return Response(status: .ok, headers: headers, body: .init(data: data))
        case .partial(let range):
            headers.replaceOrAdd(name: .contentRange, value: "bytes \(range.lowerBound)-\(range.upperBound)/\(data.count)")
            let slice = data.subdata(in: (data.startIndex + range.lowerBound)..<(data.startIndex + range.upperBound + 1))
            return Response(status: .partialContent, headers: headers, body: .init(data: slice))
        case .unsatisfiable:
            headers.replaceOrAdd(name: .contentRange, value: "bytes */\(data.count)")
            return Response(status: .rangeNotSatisfiable, headers: headers)
        }
    }
}

struct CleanupAttachmentsCommand: AsyncCommand {
    struct Signature: CommandSignature {}
    let help = "Delete expired uploads, orphaned attachment objects and voice audio past its retention (24 h / 7 days)."
    func run(using context: CommandContext, signature: Signature) async throws {
        let service = AttachmentService(settings: context.application.settings)
        // Voice retention first: it never throws on a storage failure, and `cleanup` rethrows the first error after its sweep.
        let voice = try await VoiceRetention.sweep(db: context.application.db, service: service)
        let count = try await service.cleanup(db: context.application.db)
        context.console.print("Removed \(count) attachments and \(voice) voice recordings.")
    }
}

func configureAttachments(_ app: Application) {
    app.migrations.add(CreateAttachmentSchema())
    app.migrations.add(AddAttachmentBlobStorage())
    app.migrations.add(AddAttachmentSuperseded())
    app.migrations.add(CreateAttachmentThumbnails())
    app.migrations.add(AddAttachmentTaskIndex())
    app.lifecycle.use(ThumbnailBackfill())
    app.asyncCommands.use(AttachmentsCommandGroup(), as: "attachments")
    app.asyncCommands.use(CleanupAttachmentsCommand(), as: "cleanup-uploads")
}
