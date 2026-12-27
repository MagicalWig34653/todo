import FluentKit
import FluentSQL

extension QueryBuilder {
    /// `all()` for large results (card D2B38E1E): Fluent builds its models on the connection's event loop, so one list
    /// of thousands of rows holds up every other request of that loop. Here the loop only collects the rows; the models
    /// are built afterwards. The SQL is the one `all()` would run. Joined queries stay on `all()`. This path skips Fluent's soft-delete filter:
    /// a `TodoTask` query has to filter `deletedAt == nil` itself (cards in the trash, ADR 0054).
    func allOffEventLoop() async throws -> [Model] {
        guard let sql = database as? any SQLDatabase, query.joins.isEmpty else { return try await all() }
        var query = query
        if query.fields.isEmpty {
            query.fields = Model.keys.map { .extendedPath([$0], schema: Model.schemaOrAlias, space: Model.spaceIfNotAliased) }
        }
        let expression = SQLQueryConverter(delegate: ReadConverterDelegate()).convert(query)
        let rows = try await sql.collect(expression)
        let prefix = [Model.spaceIfNotAliased, Model.schemaOrAlias].compactMap { $0 }.joined(separator: "_") + "_"
        return try rows.map { row in
            let model = Model()
            try model.output(from: AliasedRowOutput(row: row, prefix: prefix))
            return model
        }
    }
}

extension SQLDatabase {
    /// The rows of a query. The event loop only collects them; whoever called reads them afterwards, off the loop.
    func collect(_ query: any SQLExpression) async throws -> [any SQLRow] {
        let collected = RowCollector()
        try await execute(sql: query) { collected.rows.append($0) }.get()
        return collected.rows
    }
}

/// Filled on the event loop only and read after the query has finished.
private final class RowCollector: @unchecked Sendable {
    var rows: [any SQLRow] = []
}

/// Reads never create schemas, so no custom data type is ever asked for.
private struct ReadConverterDelegate: SQLConverterDelegate {
    func customDataType(_ dataType: DatabaseSchema.DataType) -> (any SQLExpression)? { nil }
    func beforeConvert(_ schema: DatabaseSchema) -> DatabaseSchema { schema }
}

/// A row of a Fluent select, whose columns are named `<schema>_<field>`.
private struct AliasedRowOutput: DatabaseOutput {
    let row: any SQLRow
    let prefix: String

    var description: String { "\(row)" }
    func schema(_ schema: String) -> any DatabaseOutput { self }
    func contains(_ key: FieldKey) -> Bool { row.contains(column: prefix + key.description) }
    func decodeNil(_ key: FieldKey) throws -> Bool { try row.decodeNil(column: prefix + key.description) }
    func decode<T: Decodable>(_ key: FieldKey, as type: T.Type) throws -> T {
        try row.decode(column: prefix + key.description, as: T.self)
    }
}
