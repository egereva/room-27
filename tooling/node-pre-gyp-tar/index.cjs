const { PassThrough, Readable, Writable } = require('node:stream')
const tar = require('tar8')

// node-pre-gyp 2.0.3 uses the tar 7 callback and writable-stream APIs.
exports.create = function create(options, files, callback) {
  const result = tar.create(options, files)
  if (!callback) return result
  result.then(() => callback(null), callback)
}

exports.extract = function extract(options) {
  if (options.file) return tar.extract(options)

  const input = new PassThrough()
  const extraction = tar.extract({ ...options, input: Readable.toWeb(input) })
  const destination = new Writable({
    write(chunk, encoding, callback) {
      input.write(chunk, encoding, callback)
    },
    final(callback) {
      input.end()
      extraction.then(() => callback(null), callback)
    },
    destroy(error, callback) {
      input.destroy()
      callback(error)
    },
  })
  extraction.catch(error => destination.destroy(error))
  return destination
}
